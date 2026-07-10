from redis import Redis
from rq import Queue

from app.core.config import get_settings

settings = get_settings()

_redis_conn = Redis.from_url(settings.REDIS_URL)
ingestion_queue = Queue("ingestion", connection=_redis_conn)
