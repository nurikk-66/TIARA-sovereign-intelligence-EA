from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_current_admin
from app.db.session import get_db
from app.models.query_log import QueryLog
from app.models.user import User
from app.schemas.audit import AuditLogEntryResponse

router = APIRouter()

PAGE_SIZE = 50


@router.get("", response_model=list[AuditLogEntryResponse])
async def get_audit_log(
    page: int = Query(default=1, ge=1),
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    offset = (page - 1) * PAGE_SIZE
    result = await db.execute(
        select(QueryLog, User.email)
        .join(User, User.id == QueryLog.user_id, isouter=True)
        .where(QueryLog.tenant_id == current_user.tenant_id)
        .order_by(QueryLog.created_at.desc())
        .offset(offset)
        .limit(PAGE_SIZE)
    )
    rows = result.all()

    return [
        AuditLogEntryResponse(
            id=str(log.id),
            user_email=email or "system",
            question=log.question,
            document_ids=[str(doc_id) for doc_id in log.document_ids],
            latency_ms=log.latency_ms,
            created_at=log.created_at,
        )
        for log, email in rows
    ]
