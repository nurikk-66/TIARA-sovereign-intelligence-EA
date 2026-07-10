from fastapi import APIRouter, Depends, Request
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_current_user
from app.core.limiter import limiter
from app.db.session import get_db
from app.models.user import User
from app.schemas.query import QueryRequest
from app.services.rag_service import stream_answer

router = APIRouter()


@router.post("")
@limiter.limit("60/minute")
async def query_documents(
    request: Request,
    payload: QueryRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return StreamingResponse(
        stream_answer(
            question=payload.question,
            document_ids=payload.document_ids,
            tenant_id=str(current_user.tenant_id),
            user_id=str(current_user.id),
            db=db,
        ),
        media_type="text/event-stream",
    )
