"""
Evaluation engine: runs prompt variants against Claude and GPT-4o, then uses
Claude as an LLM judge to score each response on faithfulness, relevance, and
hallucination rate.
"""

from __future__ import annotations

import asyncio
import json
import os
import time
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from google import genai as google_genai
from anthropic import AsyncAnthropic

from models import EvaluationRequest, ScoreBreakdown, VariantResult
from rag import rag_pipeline
from templating import apply_strategy

# ---------------------------------------------------------------------------
# Clients
# ---------------------------------------------------------------------------

anthropic_client = AsyncAnthropic(api_key=os.getenv("ANTHROPIC_API_KEY"))
gemini_client = google_genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

# Model identifiers
CLAUDE_MODEL = "claude-sonnet-4-20250514"   # user-specified evaluation model
JUDGE_MODEL = "claude-sonnet-4-20250514"    # LLM-as-judge model
GEMINI_MODEL = "gemini-2.0-flash"

# ---------------------------------------------------------------------------
# Token pricing (per-token, not per-million)
# Claude Sonnet 4:   $3/1M input, $15/1M output
# Gemini 1.5 Flash:  $0.075/1M input, $0.30/1M output
# ---------------------------------------------------------------------------
_PRICE: Dict[str, Dict[str, float]] = {
    "claude": {"input": 3.0 / 1_000_000,    "output": 15.0 / 1_000_000},
    "gemini": {"input": 0.075 / 1_000_000,  "output": 0.30 / 1_000_000},
}


# ---------------------------------------------------------------------------
# Main evaluation entry point
# ---------------------------------------------------------------------------

async def run_evaluation(
    request: EvaluationRequest,
    evaluation_id: str,
) -> List[VariantResult]:
    """
    For each (variant × strategy × model) combination, build the final prompt,
    call the LLM, judge the response, and return a list of VariantResult objects.
    """
    tasks: List[asyncio.Task] = []

    for variant in request.variants:
        for strategy in request.strategies:
            for model in request.models:
                tasks.append(
                    asyncio.create_task(
                        _evaluate_single(
                            evaluation_id=evaluation_id,
                            base_prompt=request.base_prompt,
                            variant=variant,
                            strategy=strategy,
                            model=model,
                            doc_id=request.doc_id,
                            few_shot_examples=[
                                ex.model_dump() for ex in request.few_shot_examples
                            ] if request.few_shot_examples else None,
                            structured_schema=request.structured_schema,
                        )
                    )
                )

    results = await asyncio.gather(*tasks, return_exceptions=True)

    # Filter out exceptions (log them) and return successes
    valid: List[VariantResult] = []
    for r in results:
        if isinstance(r, Exception):
            print(f"[evaluator] Task error: {r}")
        else:
            valid.append(r)
    return valid


# ---------------------------------------------------------------------------
# Single evaluation task
# ---------------------------------------------------------------------------

async def _evaluate_single(
    evaluation_id: str,
    base_prompt: str,
    variant: Any,
    strategy: str,
    model: str,
    doc_id: Optional[str],
    few_shot_examples: Optional[List[Dict]],
    structured_schema: Optional[Dict],
) -> VariantResult:
    # 1. Retrieve RAG context
    rag_context = ""
    if doc_id:
        chunks = await rag_pipeline.retrieve(base_prompt, doc_id, top_k=5)
        rag_context = "\n\n".join(chunks)

    # 2. Build final prompt from variant text + strategy scaffolding
    prompt_used = apply_strategy(
        base_prompt=variant.prompt,
        strategy=strategy,
        few_shot_examples=few_shot_examples,
        structured_schema=structured_schema,
        rag_context=rag_context if rag_context else None,
    )

    # 3. Call the target LLM and measure latency
    t0 = time.perf_counter()
    if model == "claude":
        response_text, input_tokens, output_tokens = await _call_claude(prompt_used)
    elif model == "gemini":
        response_text, input_tokens, output_tokens = await _call_gemini(prompt_used)
    else:
        raise ValueError(f"Unknown model: {model}")
    latency_ms = (time.perf_counter() - t0) * 1000

    # 4. Judge the response
    scores = await _judge_response(
        question=base_prompt,
        response=response_text,
        context=rag_context,
    )

    # 5. Compute token cost
    price = _PRICE.get(model, {"input": 0, "output": 0})
    token_cost = input_tokens * price["input"] + output_tokens * price["output"]

    return VariantResult(
        id=str(uuid.uuid4()),
        evaluation_id=evaluation_id,
        variant_name=variant.name,
        strategy=strategy,
        model=model,
        prompt_used=prompt_used,
        response=response_text,
        scores=scores,
        latency_ms=round(latency_ms, 1),
        input_tokens=input_tokens,
        output_tokens=output_tokens,
        token_cost=round(token_cost, 6),
        created_at=datetime.now(timezone.utc).isoformat(),
    )


# ---------------------------------------------------------------------------
# LLM callers
# ---------------------------------------------------------------------------

async def _call_claude(prompt: str) -> tuple[str, int, int]:
    resp = await anthropic_client.messages.create(
        model=CLAUDE_MODEL,
        max_tokens=1024,
        messages=[{"role": "user", "content": prompt}],
    )
    text = resp.content[0].text if resp.content else ""
    return text, resp.usage.input_tokens, resp.usage.output_tokens


async def _call_gemini(prompt: str) -> tuple[str, int, int]:
    resp = await gemini_client.aio.models.generate_content(
        model=GEMINI_MODEL,
        contents=prompt,
    )
    text = resp.text or ""
    meta = resp.usage_metadata
    input_tokens = (meta.prompt_token_count or 0) if meta else 0
    output_tokens = (meta.candidates_token_count or 0) if meta else 0
    return text, input_tokens, output_tokens


# ---------------------------------------------------------------------------
# LLM-as-judge scoring
# ---------------------------------------------------------------------------

_JUDGE_SYSTEM = """\
You are an expert evaluator of LLM responses. Given a question, an optional \
reference context, and a model response, score the response on three dimensions \
using a 0–10 scale. Reply with ONLY a JSON object — no extra text.

Dimensions:
- faithfulness (0–10): How well the response is grounded in / consistent with
  the provided context. If no context was given, score 10 if the claims are
  plausible and 5 if uncertain.
- relevance (0–10): How directly and completely the response addresses the question.
- hallucination_rate (0–10): 10 means zero hallucinated facts; 0 means the response
  is entirely fabricated beyond the context/question.

Output format:
{"faithfulness": <float>, "relevance": <float>, "hallucination_rate": <float>}
"""


async def _judge_response(
    question: str,
    response: str,
    context: str,
) -> ScoreBreakdown:
    context_block = f"Context:\n{context}\n\n" if context.strip() else "(No context provided)\n\n"
    user_msg = (
        f"{context_block}"
        f"Question: {question}\n\n"
        f"Model response:\n{response}"
    )

    try:
        judge_resp = await anthropic_client.messages.create(
            model=JUDGE_MODEL,
            max_tokens=128,
            system=_JUDGE_SYSTEM,
            messages=[{"role": "user", "content": user_msg}],
        )
        raw = judge_resp.content[0].text.strip()
        # Strip markdown fences if present
        if raw.startswith("```"):
            raw = raw.split("```")[1]
            if raw.startswith("json"):
                raw = raw[4:]
        data = json.loads(raw)
        return ScoreBreakdown(
            faithfulness=float(data.get("faithfulness", 5)),
            relevance=float(data.get("relevance", 5)),
            hallucination_rate=float(data.get("hallucination_rate", 5)),
        )
    except Exception as e:
        print(f"[judge] Scoring failed: {e}")
        # Return neutral scores on failure so the result is still stored
        return ScoreBreakdown(faithfulness=5.0, relevance=5.0, hallucination_rate=5.0)
