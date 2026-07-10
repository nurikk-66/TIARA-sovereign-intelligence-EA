import asyncio
import io
import uuid

from docx import Document as DocxDocument
from pypdf import PdfReader
from qdrant_client.http.models import Distance, PointStruct, VectorParams

from app.core.qdrant import qdrant_client
from app.db.session import AsyncSessionLocal
from app.models.chunk import Chunk
from app.models.document import Document
from app.services.embedding_service import EMBEDDING_DIM, embed_text

COLLECTION_NAME = "document_chunks"
CHUNK_SIZE_CHARS = 1200
CHUNK_OVERLAP_CHARS = 200

PDF_CONTENT_TYPE = "application/pdf"
DOCX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"


def _extract_pages(content_type: str, file_bytes: bytes) -> list[str]:
    if content_type == PDF_CONTENT_TYPE:
        reader = PdfReader(io.BytesIO(file_bytes))
        return [page.extract_text() or "" for page in reader.pages]
    if content_type == DOCX_CONTENT_TYPE:
        doc = DocxDocument(io.BytesIO(file_bytes))
        return ["\n".join(paragraph.text for paragraph in doc.paragraphs)]
    return [file_bytes.decode("utf-8", errors="ignore")]


def _chunk_page(text: str) -> list[str]:
    chunks: list[str] = []
    start = 0
    while start < len(text):
        end = start + CHUNK_SIZE_CHARS
        chunks.append(text[start:end])
        start = end - CHUNK_OVERLAP_CHARS
    return [chunk.strip() for chunk in chunks if chunk.strip()]


async def _ensure_collection() -> None:
    collections = await qdrant_client.get_collections()
    existing_names = {c.name for c in collections.collections}
    if COLLECTION_NAME not in existing_names:
        await qdrant_client.create_collection(
            collection_name=COLLECTION_NAME,
            vectors_config=VectorParams(size=EMBEDDING_DIM, distance=Distance.COSINE),
        )


async def _ingest_document_async(
    *,
    document_id: str,
    tenant_id: str,
    filename: str,
    content_type: str,
    file_bytes: bytes,
) -> None:
    await _ensure_collection()

    async with AsyncSessionLocal() as db:
        document = await db.get(Document, uuid.UUID(document_id))
        if document is None:
            return

        try:
            pages = _extract_pages(content_type, file_bytes)
            points: list[PointStruct] = []

            for page_number, page_text in enumerate(pages, start=1):
                for chunk_text in _chunk_page(page_text):
                    vector = await embed_text(chunk_text)
                    chunk_id = uuid.uuid4()

                    db.add(
                        Chunk(
                            id=chunk_id,
                            document_id=document.id,
                            tenant_id=uuid.UUID(tenant_id),
                            page_number=page_number,
                            text=chunk_text,
                            qdrant_point_id=chunk_id,
                        )
                    )
                    points.append(
                        PointStruct(
                            id=str(chunk_id),
                            vector=vector,
                            payload={
                                "tenant_id": tenant_id,
                                "document_id": document_id,
                                "filename": filename,
                                "page_number": page_number,
                                "text": chunk_text,
                            },
                        )
                    )

            if points:
                await qdrant_client.upsert(collection_name=COLLECTION_NAME, points=points)

            document.status = "ready"
            document.page_count = len(pages)
            await db.commit()

        except Exception:
            await db.rollback()
            document.status = "failed"
            await db.commit()
            raise


def ingest_document(
    *,
    document_id: str,
    tenant_id: str,
    filename: str,
    content_type: str,
    file_bytes: bytes,
) -> None:
    asyncio.run(
        _ingest_document_async(
            document_id=document_id,
            tenant_id=tenant_id,
            filename=filename,
            content_type=content_type,
            file_bytes=file_bytes,
        )
    )
