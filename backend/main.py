"""
PromptLens FastAPI backend.

Endpoints
---------
POST /evaluate          – run a prompt variant benchmark
POST /upload-doc        – upload source document for RAG
GET  /results           – return all past evaluation summaries
GET  /results/{id}      – return a specific evaluation with full scores
"""

from __future__ import annotations

import json
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import List

import aiosqlite
from fastapi import FastAPI, HTTPException, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware

from models import (
    EvaluationRequest,
    EvaluationResponse,
    EvaluationSummary,
    DocumentUploadResponse,
    VariantResult,
    ScoreBreakdown,
)
from evaluator import run_evaluation
from rag import rag_pipeline

DB_PATH = "results.db"


# ---------------------------------------------------------------------------
# DB helpers
# ---------------------------------------------------------------------------

async def init_db() -> None:
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("""
            CREATE TABLE IF NOT EXISTS evaluations (
                id          TEXT PRIMARY KEY,
                created_at  TEXT NOT NULL,
                base_prompt TEXT NOT NULL,
                strategies  TEXT NOT NULL,
                models      TEXT NOT NULL
            )
        """)
        await db.execute("""
            CREATE TABLE IF NOT EXISTS results (
                id                TEXT PRIMARY KEY,
                evaluation_id     TEXT NOT NULL,
                variant_name      TEXT NOT NULL,
                strategy          TEXT NOT NULL,
                model             TEXT NOT NULL,
                prompt_used       TEXT NOT NULL,
                response          TEXT NOT NULL,
                faithfulness      REAL NOT NULL,
                relevance         REAL NOT NULL,
                hallucination_rate REAL NOT NULL,
                latency_ms        REAL NOT NULL,
                input_tokens      INTEGER NOT NULL,
                output_tokens     INTEGER NOT NULL,
                token_cost        REAL NOT NULL,
                created_at        TEXT NOT NULL,
                FOREIGN KEY (evaluation_id) REFERENCES evaluations(id)
            )
        """)
        await db.commit()


async def save_evaluation(
    evaluation_id: str,
    created_at: str,
    base_prompt: str,
    strategies: List[str],
    models: List[str],
    results: List[VariantResult],
) -> None:
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            "INSERT INTO evaluations (id, created_at, base_prompt, strategies, models) "
            "VALUES (?, ?, ?, ?, ?)",
            (evaluation_id, created_at, base_prompt,
             json.dumps(strategies), json.dumps(models)),
        )
        for r in results:
            await db.execute(
                """INSERT INTO results
                   (id, evaluation_id, variant_name, strategy, model, prompt_used,
                    response, faithfulness, relevance, hallucination_rate,
                    latency_ms, input_tokens, output_tokens, token_cost, created_at)
                   VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                (
                    r.id, r.evaluation_id, r.variant_name, r.strategy, r.model,
                    r.prompt_used, r.response,
                    r.scores.faithfulness, r.scores.relevance, r.scores.hallucination_rate,
                    r.latency_ms, r.input_tokens, r.output_tokens, r.token_cost,
                    r.created_at,
                ),
            )
        await db.commit()


def _row_to_result(row: tuple) -> VariantResult:
    (rid, eid, vname, strategy, model, prompt_used, response,
     faithfulness, relevance, hallucination_rate,
     latency_ms, input_tokens, output_tokens, token_cost, created_at) = row
    return VariantResult(
        id=rid,
        evaluation_id=eid,
        variant_name=vname,
        strategy=strategy,
        model=model,
        prompt_used=prompt_used,
        response=response,
        scores=ScoreBreakdown(
            faithfulness=faithfulness,
            relevance=relevance,
            hallucination_rate=hallucination_rate,
        ),
        latency_ms=latency_ms,
        input_tokens=input_tokens,
        output_tokens=output_tokens,
        token_cost=token_cost,
        created_at=created_at,
    )


# ---------------------------------------------------------------------------
# App
# ---------------------------------------------------------------------------

@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    yield


app = FastAPI(title="PromptLens API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@app.post("/evaluate", response_model=EvaluationResponse)
async def evaluate(request: EvaluationRequest):
    """Run each prompt variant × strategy × model combination and score results."""
    evaluation_id = str(uuid.uuid4())
    created_at = datetime.now(timezone.utc).isoformat()

    results = await run_evaluation(request, evaluation_id)
    if not results:
        raise HTTPException(status_code=500, detail="All evaluation tasks failed.")

    await save_evaluation(
        evaluation_id=evaluation_id,
        created_at=created_at,
        base_prompt=request.base_prompt,
        strategies=request.strategies,
        models=request.models,
        results=results,
    )

    return EvaluationResponse(
        evaluation_id=evaluation_id,
        created_at=created_at,
        base_prompt=request.base_prompt,
        results=results,
    )


@app.post("/upload-doc", response_model=DocumentUploadResponse)
async def upload_doc(file: UploadFile = File(...)):
    """Upload a PDF or plain-text document for RAG-grounded evaluation."""
    content = await file.read()
    filename = file.filename or "document.txt"
    try:
        doc_id = await rag_pipeline.upload_document(content, filename)
    except Exception as e:
        raise HTTPException(status_code=422, detail=str(e))

    chunk_count = rag_pipeline.doc_chunk_count(doc_id)
    return DocumentUploadResponse(
        doc_id=doc_id,
        filename=filename,
        chunk_count=chunk_count,
        message=f"Indexed {chunk_count} chunks from '{filename}'.",
    )


@app.get("/results", response_model=List[EvaluationSummary])
async def get_all_results():
    """Return a summary list of all past evaluations."""
    async with aiosqlite.connect(DB_PATH) as db:
        cursor = await db.execute(
            "SELECT id, created_at, base_prompt, strategies, models "
            "FROM evaluations ORDER BY created_at DESC"
        )
        rows = await cursor.fetchall()

    summaries: List[EvaluationSummary] = []
    for eid, created_at, base_prompt, strategies_json, models_json in rows:
        async with aiosqlite.connect(DB_PATH) as db:
            cursor = await db.execute(
                "SELECT COUNT(*) FROM results WHERE evaluation_id = ?", (eid,)
            )
            (count,) = await cursor.fetchone()
        summaries.append(
            EvaluationSummary(
                evaluation_id=eid,
                created_at=created_at,
                base_prompt=base_prompt,
                variant_count=count,
                strategies=json.loads(strategies_json),
                models=json.loads(models_json),
            )
        )
    return summaries


@app.get("/results/{evaluation_id}", response_model=EvaluationResponse)
async def get_result(evaluation_id: str):
    """Return a specific evaluation with all variant results."""
    async with aiosqlite.connect(DB_PATH) as db:
        cursor = await db.execute(
            "SELECT id, created_at, base_prompt FROM evaluations WHERE id = ?",
            (evaluation_id,),
        )
        row = await cursor.fetchone()

    if not row:
        raise HTTPException(status_code=404, detail="Evaluation not found.")

    eid, created_at, base_prompt = row

    async with aiosqlite.connect(DB_PATH) as db:
        cursor = await db.execute(
            "SELECT id, evaluation_id, variant_name, strategy, model, prompt_used, "
            "response, faithfulness, relevance, hallucination_rate, "
            "latency_ms, input_tokens, output_tokens, token_cost, created_at "
            "FROM results WHERE evaluation_id = ? ORDER BY created_at",
            (evaluation_id,),
        )
        result_rows = await cursor.fetchall()

    results = [_row_to_result(r) for r in result_rows]

    return EvaluationResponse(
        evaluation_id=eid,
        created_at=created_at,
        base_prompt=base_prompt,
        results=results,
    )
