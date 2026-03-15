"""
Prompt templating strategies:
  vanilla   – prompt as-is
  cot       – chain-of-thought scaffold
  few_shot  – inject N input/output examples before the question
  structured – ask model to respond as JSON matching a schema
"""

from __future__ import annotations

import json
from typing import Any, Dict, List, Optional


def apply_strategy(
    base_prompt: str,
    strategy: str,
    few_shot_examples: Optional[List[Dict[str, str]]] = None,
    structured_schema: Optional[Dict[str, Any]] = None,
    rag_context: Optional[str] = None,
) -> str:
    """
    Build the final prompt string that will be sent to the LLM.

    Parameters
    ----------
    base_prompt:        The user-supplied prompt / question.
    strategy:           One of 'vanilla', 'cot', 'few_shot', 'structured'.
    few_shot_examples:  List of {'input': ..., 'output': ...} dicts (few_shot only).
    structured_schema:  JSON schema dict describing the expected output (structured only).
    rag_context:        Retrieved document chunks joined into a single string.
    """
    parts: List[str] = []

    # Prepend RAG context if available
    if rag_context and rag_context.strip():
        parts.append(
            "Use the following context to inform your answer:\n"
            "---\n"
            f"{rag_context.strip()}\n"
            "---\n"
        )

    if strategy == "cot":
        parts.append(base_prompt)
        parts.append(
            "\nThink step by step before providing your final answer. "
            "Show your reasoning process clearly."
        )

    elif strategy == "few_shot":
        if few_shot_examples:
            examples_block = "\n\n".join(
                f"Example {i + 1}:\nInput: {ex['input']}\nOutput: {ex['output']}"
                for i, ex in enumerate(few_shot_examples)
            )
            parts.append(examples_block)
            parts.append(f"\nNow answer the following:\nInput: {base_prompt}\nOutput:")
        else:
            # Fall back to vanilla if no examples supplied
            parts.append(base_prompt)

    elif strategy == "structured":
        parts.append(base_prompt)
        if structured_schema:
            schema_str = json.dumps(structured_schema, indent=2)
            parts.append(
                f"\nRespond ONLY with valid JSON that matches this schema:\n```json\n{schema_str}\n```"
            )
        else:
            parts.append(
                '\nRespond ONLY with valid JSON. Include all relevant fields from your answer.'
            )

    else:  # vanilla (default)
        parts.append(base_prompt)

    return "\n".join(parts)


def describe_strategy(strategy: str) -> str:
    """Human-readable description for display in the dashboard."""
    return {
        "vanilla": "Vanilla (no scaffolding)",
        "cot": "Chain-of-Thought",
        "few_shot": "Few-Shot",
        "structured": "Structured Output (JSON)",
    }.get(strategy, strategy)
