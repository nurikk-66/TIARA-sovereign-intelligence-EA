from datetime import datetime

from pydantic import BaseModel


class DocumentResponse(BaseModel):
    id: str
    filename: str
    page_count: int
    status: str
    uploaded_by: str
    created_at: datetime


class DocumentStatusResponse(BaseModel):
    status: str
    page_count: int


class DocumentUploadResponse(BaseModel):
    document_id: str
    status: str
