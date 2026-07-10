import logging
import time
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from sqlalchemy.exc import SQLAlchemyError

from app.api.v1 import auth, documents, query, audit, system
from app.core.config import get_settings
from app.core.limiter import limiter
from app.db.session import engine, Base
from app import models  # noqa: F401  registers all tables on Base.metadata before create_all runs

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("sovereignrag")

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    logger.info("SovereignRAG API started | env=%s", settings.ENVIRONMENT)
    yield
    await engine.dispose()
    logger.info("SovereignRAG API shut down cleanly")


app = FastAPI(
    title="SovereignRAG API",
    version="1.0.0",
    description=(
        "Multi-tenant, self-hosted RAG platform for confidential enterprise "
        "documents. Inference, embeddings, and vector search run entirely on "
        "AMD ROCm infrastructure — no third-party model API is ever called."
    ),
    lifespan=lifespan,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.middleware("http")
async def request_context_middleware(request: Request, call_next):
    request_id = str(uuid.uuid4())
    start = time.perf_counter()
    request.state.request_id = request_id
    try:
        response = await call_next(request)
    except Exception:
        logger.exception(
            "Unhandled error | request_id=%s path=%s", request_id, request.url.path
        )
        raise
    duration_ms = round((time.perf_counter() - start) * 1000, 2)
    response.headers["X-Request-ID"] = request_id
    logger.info(
        "%s %s | status=%s | %sms | request_id=%s",
        request.method,
        request.url.path,
        response.status_code,
        duration_ms,
        request_id,
    )
    return response


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={
            "error": "validation_error",
            "request_id": getattr(request.state, "request_id", None),
            "details": exc.errors(),
        },
    )


@app.exception_handler(SQLAlchemyError)
async def db_exception_handler(request: Request, exc: SQLAlchemyError):
    logger.error(
        "Database error | request_id=%s | %s",
        getattr(request.state, "request_id", None),
        str(exc),
    )
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content={
            "error": "database_unavailable",
            "request_id": getattr(request.state, "request_id", None),
        },
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    logger.exception(
        "Unhandled exception | request_id=%s", getattr(request.state, "request_id", None)
    )
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "error": "internal_server_error",
            "request_id": getattr(request.state, "request_id", None),
        },
    )


app.include_router(auth.router, prefix="/api/v1/auth", tags=["auth"])
app.include_router(documents.router, prefix="/api/v1/documents", tags=["documents"])
app.include_router(query.router, prefix="/api/v1/query", tags=["query"])
app.include_router(audit.router, prefix="/api/v1/audit-log", tags=["audit"])
app.include_router(system.router, prefix="/api/v1/system", tags=["system"])


@app.get("/api/v1/health", tags=["health"])
async def health_check():
    return {"status": "ok", "service": "sovereignrag-api", "version": "1.0.0"}
