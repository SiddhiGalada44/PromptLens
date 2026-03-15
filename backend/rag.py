"""
RAG pipeline: chunk → embed with OpenAI text-embedding-3-small → store in FAISS.
Each uploaded document gets its own doc_id; chunks are stored with doc-level
metadata so retrieval can be scoped to a single document.
"""

from __future__ import annotations

import io
import os
import uuid
from typing import Dict, List

import asyncio

import faiss
import numpy as np
from google import genai as google_genai

# Optional PDF support
try:
    from pypdf import PdfReader
    _PYPDF_AVAILABLE = True
except ImportError:
    _PYPDF_AVAILABLE = False

gemini_client = google_genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

EMBED_MODEL = "text-embedding-004"
EMBED_DIM = 768  # text-embedding-004 dimension
CHUNK_SIZE = 400  # words per chunk
CHUNK_OVERLAP = 50  # words of overlap between consecutive chunks


class RAGPipeline:
    """In-process FAISS vector store with per-document isolation."""

    def __init__(self) -> None:
        # Flat inner-product index (cosine after L2 normalisation)
        self._index: faiss.IndexFlatIP = faiss.IndexFlatIP(EMBED_DIM)
        # Parallel list to FAISS rows
        self._chunks: List[str] = []
        self._doc_ids: List[str] = []
        # doc_id → chunk count for bookkeeping
        self._doc_meta: Dict[str, int] = {}

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    async def upload_document(self, content: bytes, filename: str) -> str:
        """Parse, chunk, embed and index a document. Returns a doc_id."""
        text = self._extract_text(content, filename)
        chunks = self._chunk_text(text)
        if not chunks:
            raise ValueError("Document produced no text chunks after extraction.")

        doc_id = str(uuid.uuid4())
        embeddings = await self._embed_chunks(chunks)

        # Normalise for cosine similarity
        faiss.normalize_L2(embeddings)
        self._index.add(embeddings)

        for chunk in chunks:
            self._chunks.append(chunk)
            self._doc_ids.append(doc_id)

        self._doc_meta[doc_id] = len(chunks)
        return doc_id

    async def retrieve(self, query: str, doc_id: str, top_k: int = 5) -> List[str]:
        """Return top-k chunks from *doc_id* closest to *query*."""
        if self._index.ntotal == 0:
            return []

        q_emb = await self._embed_single(query)
        faiss.normalize_L2(q_emb)

        # Search more candidates so we can filter by doc_id
        search_k = min(self._index.ntotal, top_k * 10)
        distances, indices = self._index.search(q_emb, search_k)

        results: List[str] = []
        for idx in indices[0]:
            if idx < 0 or idx >= len(self._chunks):
                continue
            if self._doc_ids[idx] == doc_id:
                results.append(self._chunks[idx])
            if len(results) >= top_k:
                break
        return results

    def doc_chunk_count(self, doc_id: str) -> int:
        return self._doc_meta.get(doc_id, 0)

    # ------------------------------------------------------------------
    # Private helpers
    # ------------------------------------------------------------------

    def _extract_text(self, content: bytes, filename: str) -> str:
        if filename.lower().endswith(".pdf"):
            if not _PYPDF_AVAILABLE:
                raise RuntimeError("pypdf is required for PDF uploads. pip install pypdf")
            reader = PdfReader(io.BytesIO(content))
            return "\n".join(
                page.extract_text() or "" for page in reader.pages
            )
        # Plain text
        return content.decode("utf-8", errors="replace")

    def _chunk_text(self, text: str) -> List[str]:
        words = text.split()
        chunks: List[str] = []
        start = 0
        while start < len(words):
            end = min(start + CHUNK_SIZE, len(words))
            chunks.append(" ".join(words[start:end]))
            if end == len(words):
                break
            start += CHUNK_SIZE - CHUNK_OVERLAP
        return [c for c in chunks if c.strip()]

    async def _embed_chunks(self, chunks: List[str]) -> np.ndarray:
        """Embed chunks concurrently using Gemini text-embedding-004."""
        async def _embed_one(chunk: str) -> List[float]:
            result = await gemini_client.aio.models.embed_content(
                model=EMBED_MODEL,
                contents=chunk,
            )
            return result.embeddings[0].values

        embeddings = await asyncio.gather(*[_embed_one(c) for c in chunks])
        return np.array(embeddings, dtype=np.float32)

    async def _embed_single(self, text: str) -> np.ndarray:
        result = await gemini_client.aio.models.embed_content(
            model=EMBED_MODEL,
            contents=text,
        )
        return np.array([result.embeddings[0].values], dtype=np.float32)


# Module-level singleton
rag_pipeline = RAGPipeline()
