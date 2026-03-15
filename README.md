# PromptLens

Evaluate and benchmark prompt variants across multiple LLMs with automatic RAG grounding, LLM-as-judge scoring, and an interactive React dashboard.

## Features

- **Prompt Benchmarking** – run multiple prompt variants against Claude (Sonnet 4) and GPT-4o simultaneously
- **RAG Pipeline** – upload a PDF or text file; chunks are embedded with `text-embedding-3-small` and stored in FAISS; retrieved context grounds responses and scoring
- **Prompt Strategies** – vanilla, chain-of-thought, few-shot, and structured (JSON) output
- **LLM-as-Judge Scoring** – Claude scores each response on faithfulness (0-10), relevance (0-10), and hallucination rate (0-10)
- **Dashboard** – sortable results table with prompt/response drill-down, Recharts bar chart grouped by variant/model/strategy

## Project Structure

```
promptlens/
├── backend/
│   ├── main.py          # FastAPI app — all endpoints
│   ├── evaluator.py     # Runs LLM calls + LLM-as-judge scoring
│   ├── rag.py           # FAISS vector store + OpenAI embeddings
│   ├── templating.py    # CoT, few-shot, structured prompt builders
│   └── models.py        # Pydantic request/response schemas
├── frontend/
│   ├── index.html
│   ├── vite.config.js
│   ├── package.json
│   └── src/
│       ├── main.jsx
│       ├── App.jsx
│       └── components/
│           ├── EvalForm.jsx       # Input form
│           ├── ResultsTable.jsx   # Sortable results table
│           └── ScoreChart.jsx     # Recharts bar chart
├── requirements.txt
└── README.md
```

## Setup

### 1. Environment Variables

Create a `.env` file or export these in your shell:

```bash
export ANTHROPIC_API_KEY="sk-ant-..."
export OPENAI_API_KEY="sk-..."
```

### 2. Backend

```bash
cd backend
python -m venv venv
source venv/bin/activate      # Windows: venv\Scripts\activate
pip install -r ../requirements.txt
uvicorn main:app --reload --port 8000
```

The API will be available at `http://localhost:8000`.
Interactive docs: `http://localhost:8000/docs`

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/evaluate` | Run prompt variant benchmark |
| `POST` | `/upload-doc` | Upload PDF or .txt for RAG |
| `GET` | `/results` | List all past evaluation summaries |
| `GET` | `/results/{id}` | Full evaluation with all scores |

### POST /evaluate — request body

```json
{
  "base_prompt": "Explain quantum entanglement in simple terms.",
  "variants": [
    { "name": "Concise", "prompt": "Give a brief, plain-English explanation of: {topic}" },
    { "name": "Detailed", "prompt": "Provide a thorough explanation with analogies for: {topic}" }
  ],
  "strategies": ["vanilla", "cot", "few_shot"],
  "models": ["claude", "gpt4o"],
  "doc_id": "optional-faiss-doc-id",
  "few_shot_examples": [
    { "input": "What is gravity?", "output": "A force that attracts objects toward each other." }
  ],
  "structured_schema": { "type": "object", "properties": { "answer": { "type": "string" } } }
}
```

### Scoring Scale (0–10)

| Metric | Meaning |
|--------|---------|
| **Faithfulness** | How grounded the response is in the source document |
| **Relevance** | How directly the response addresses the question |
| **Hallucination-Free** | 10 = no hallucinations, 0 = entirely fabricated |

## Models Used

| Role | Model |
|------|-------|
| Evaluation — Claude | `claude-sonnet-4-20250514` |
| Evaluation — OpenAI | `gpt-4o` |
| Embeddings | `text-embedding-3-small` |
| Judge (scoring) | `claude-sonnet-4-20250514` |
