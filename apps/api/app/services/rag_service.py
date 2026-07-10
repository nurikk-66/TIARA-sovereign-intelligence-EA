import json
import time
import uuid
from typing import AsyncGenerator

from openai import AsyncOpenAI
from qdrant_client.http.models import FieldCondition, Filter, MatchAny, MatchValue
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.qdrant import qdrant_client as _qdrant
from app.models.query_log import QueryLog
from app.services.embedding_service import embed_text

settings = get_settings()

_llm_client = AsyncOpenAI(base_url=settings.VLLM_BASE_URL, api_key="not-needed")

COLLECTION_NAME = "document_chunks"
TOP_K = 6
MAX_CONTEXT_CHARS = 6000

SYSTEM_PROMPT = (
    "You are SovereignRAG, an enterprise due-diligence assistant. Answer strictly "
    "using the CONTEXT provided below. Every factual claim must be traceable to a "
    "[n] citation matching the numbered context blocks. If the context does not "
    "contain the answer, say so explicitly — never speculate or use outside "
    "knowledge. Be precise and concise, as if briefing a partner at a law firm."
)


def _format_sse(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data)}\n\n"


async def _retrieve_chunks(
    question: str, tenant_id: str, document_ids: list[str]
) -> list[dict]:
    query_vector = await embed_text(question)

    must_conditions = [
        FieldCondition(key="tenant_id", match=MatchValue(value=tenant_id))
    ]
    if document_ids:
        must_conditions.append(
            FieldCondition(key="document_id", match=MatchAny(any=document_ids))
        )

    results = await _qdrant.search(
        collection_name=COLLECTION_NAME,
        query_vector=query_vector,
        query_filter=Filter(must=must_conditions),
        limit=TOP_K,
        with_payload=True,
    )

    return [
        {
            "chunk_id": str(point.id),
            "document_id": point.payload.get("document_id"),
            "filename": point.payload.get("filename"),
            "page_number": point.payload.get("page_number"),
            "text": point.payload.get("text", ""),
            "score": point.score,
        }
        for point in results
    ]


def _assemble_prompt(question: str, chunks: list[dict]) -> tuple[str, list[dict]]:
    context_blocks: list[str] = []
    citations: list[dict] = []
    running_length = 0

    for idx, chunk in enumerate(chunks, start=1):
        block_text = chunk["text"].strip()
        if running_length + len(block_text) > MAX_CONTEXT_CHARS:
            break
        context_blocks.append(
            f"[{idx}] (source: {chunk['filename']}, page {chunk['page_number']})\n{block_text}"
        )
        citations.append(
            {
                "index": idx,
                "document_id": chunk["document_id"],
                "filename": chunk["filename"],
                "page": chunk["page_number"],
                "snippet": block_text[:280],
            }
        )
        running_length += len(block_text)

    context_str = "\n\n".join(context_blocks)
    user_prompt = f"CONTEXT:\n{context_str}\n\nQUESTION:\n{question}"
    return user_prompt, citations


async def stream_answer(
    *,
    question: str,
    document_ids: list[str],
    tenant_id: str,
    user_id: str,
    db: AsyncSession,
) -> AsyncGenerator[str, None]:
    start_time = time.perf_counter()

    chunks = await _retrieve_chunks(question, tenant_id, document_ids)

    if not chunks:
        yield _format_sse(
            "answer_chunk",
            {"token": "No relevant content was found in the selected documents for this question."},
        )
        yield _format_sse("citations", {"citations": []})
        yield _format_sse(
            "done", {"latency_ms": round((time.perf_counter() - start_time) * 1000, 2)}
        )
        return

    user_prompt, citations = _assemble_prompt(question, chunks)

    full_answer = ""
    stream = await _llm_client.chat.completions.create(
        model="meta-llama/Llama-3.1-8B-Instruct",
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": user_prompt},
        ],
        temperature=0.1,
        max_tokens=1024,
        stream=True,
    )

    async for chunk in stream:
        delta = chunk.choices[0].delta.content if chunk.choices else None
        if delta:
            full_answer += delta
            yield _format_sse("answer_chunk", {"token": delta})

    yield _format_sse("citations", {"citations": citations})

    latency_ms = round((time.perf_counter() - start_time) * 1000, 2)

    db.add(
        QueryLog(
            id=uuid.uuid4(),
            tenant_id=tenant_id,
            user_id=user_id,
            question=question,
            document_ids=document_ids,
            answer_preview=full_answer[:500],
            latency_ms=int(latency_ms),
        )
    )
    await db.commit()

    yield _format_sse("done", {"latency_ms": latency_ms})
