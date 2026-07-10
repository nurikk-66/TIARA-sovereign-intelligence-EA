import uuid

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile, status
from qdrant_client.http.exceptions import UnexpectedResponse
from qdrant_client.http.models import FieldCondition, Filter, FilterSelector, MatchValue
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.deps import get_current_user
from app.core.limiter import limiter
from app.core.qdrant import qdrant_client
from app.db.session import get_db
from app.models.document import Document
from app.models.user import User
from app.schemas.document import DocumentResponse, DocumentStatusResponse, DocumentUploadResponse
from app.workers.ingest_worker import COLLECTION_NAME, ingest_document
from app.workers.queue import ingestion_queue

router = APIRouter()
settings = get_settings()


@router.post("/upload", response_model=DocumentUploadResponse, status_code=status.HTTP_202_ACCEPTED)
@limiter.limit("20/minute")
async def upload_document(
    request: Request,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if file.content_type not in settings.allowed_upload_types_list:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"Unsupported file type: {file.content_type}",
        )

    content = await file.read()
    max_bytes = settings.MAX_UPLOAD_MB * 1024 * 1024
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds {settings.MAX_UPLOAD_MB}MB limit",
        )

    document = Document(
        tenant_id=current_user.tenant_id,
        uploaded_by=current_user.id,
        filename=file.filename or "untitled",
        status="processing",
        page_count=0,
    )
    db.add(document)
    await db.commit()
    await db.refresh(document)

    ingestion_queue.enqueue(
        ingest_document,
        document_id=str(document.id),
        tenant_id=str(current_user.tenant_id),
        filename=document.filename,
        content_type=file.content_type,
        file_bytes=content,
    )

    return DocumentUploadResponse(document_id=str(document.id), status=document.status)


@router.get("", response_model=list[DocumentResponse])
async def list_documents(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Document, User.email)
        .join(User, User.id == Document.uploaded_by, isouter=True)
        .where(Document.tenant_id == current_user.tenant_id)
        .order_by(Document.created_at.desc())
    )
    rows = result.all()

    return [
        DocumentResponse(
            id=str(doc.id),
            filename=doc.filename,
            page_count=doc.page_count,
            status=doc.status,
            uploaded_by=email or "Unknown",
            created_at=doc.created_at,
        )
        for doc, email in rows
    ]


@router.get("/{document_id}/status", response_model=DocumentStatusResponse)
async def get_document_status(
    document_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Document).where(
            Document.id == document_id, Document.tenant_id == current_user.tenant_id
        )
    )
    document = result.scalar_one_or_none()
    if document is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")

    return DocumentStatusResponse(status=document.status, page_count=document.page_count)


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_document(
    document_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Document).where(
            Document.id == document_id, Document.tenant_id == current_user.tenant_id
        )
    )
    document = result.scalar_one_or_none()
    if document is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")

    try:
        await qdrant_client.delete(
            collection_name=COLLECTION_NAME,
            points_selector=FilterSelector(
                filter=Filter(
                    must=[FieldCondition(key="document_id", match=MatchValue(value=str(document_id)))]
                )
            ),
        )
    except UnexpectedResponse:
        pass  # collection doesn't exist yet — nothing was ever ingested for this document

    await db.delete(document)
    await db.commit()
