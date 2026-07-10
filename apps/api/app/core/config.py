from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    ENVIRONMENT: str = "development"

    DATABASE_URL: str
    REDIS_URL: str
    QDRANT_URL: str
    VLLM_BASE_URL: str
    HF_TOKEN: str = ""

    JWT_SECRET: str
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # Stored as plain comma-separated strings, not list[str] — pydantic-settings
    # attempts to JSON-decode list-typed env fields before any validator runs,
    # which crashes on a plain "a,b,c" .env value. Splitting via a property
    # sidesteps that entirely.
    CORS_ORIGINS: str = "http://localhost:3000"
    MAX_UPLOAD_MB: int = 25
    ALLOWED_UPLOAD_TYPES: str = (
        "application/pdf,"
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document,"
        "text/plain"
    )

    @property
    def cors_origins_list(self) -> list[str]:
        return [item.strip() for item in self.CORS_ORIGINS.split(",") if item.strip()]

    @property
    def allowed_upload_types_list(self) -> list[str]:
        return [item.strip() for item in self.ALLOWED_UPLOAD_TYPES.split(",") if item.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
