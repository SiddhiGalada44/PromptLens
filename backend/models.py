from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any


class PromptVariant(BaseModel):
    name: str = Field(..., description="Human-readable label for this variant")
    prompt: str = Field(..., description="The prompt text for this variant")


class FewShotExample(BaseModel):
    input: str
    output: str


class EvaluationRequest(BaseModel):
    base_prompt: str = Field(..., description="The base question / task being evaluated")
    variants: List[PromptVariant] = Field(..., min_length=1)
    strategies: List[str] = Field(
        default=["vanilla"],
        description="Strategies to apply: vanilla | cot | few_shot | structured",
    )
    models: List[str] = Field(
        default=["claude", "gpt4o"],
        description="Models to run variants against: claude | gpt4o",
    )
    doc_id: Optional[str] = Field(None, description="FAISS doc ID for RAG context")
    few_shot_examples: Optional[List[FewShotExample]] = None
    structured_schema: Optional[Dict[str, Any]] = None


class ScoreBreakdown(BaseModel):
    faithfulness: float = Field(..., description="0–10: how grounded is the response in the context")
    relevance: float = Field(..., description="0–10: how well does the response answer the question")
    hallucination_rate: float = Field(..., description="0–10: 0 = lots of hallucination, 10 = none")


class VariantResult(BaseModel):
    id: str
    evaluation_id: str
    variant_name: str
    strategy: str
    model: str
    prompt_used: str
    response: str
    scores: ScoreBreakdown
    latency_ms: float
    input_tokens: int
    output_tokens: int
    token_cost: float
    created_at: str


class EvaluationResponse(BaseModel):
    evaluation_id: str
    created_at: str
    base_prompt: str
    results: List[VariantResult]


class DocumentUploadResponse(BaseModel):
    doc_id: str
    filename: str
    chunk_count: int
    message: str


class EvaluationSummary(BaseModel):
    evaluation_id: str
    created_at: str
    base_prompt: str
    variant_count: int
    strategies: List[str]
    models: List[str]
