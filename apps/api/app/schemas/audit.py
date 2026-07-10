from datetime import datetime

from pydantic import BaseModel


class AuditLogEntryResponse(BaseModel):
    id: str
    user_email: str
    question: str
    document_ids: list[str]
    latency_ms: int
    created_at: datetime
