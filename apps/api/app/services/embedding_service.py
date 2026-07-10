import asyncio
import threading

from sentence_transformers import SentenceTransformer

EMBEDDING_MODEL_NAME = "BAAI/bge-base-en-v1.5"
EMBEDDING_DIM = 768

_model_lock = threading.Lock()
_model: SentenceTransformer | None = None


def _get_model() -> SentenceTransformer:
    global _model
    if _model is None:
        with _model_lock:
            if _model is None:
                # "cuda" is the correct device string on ROCm PyTorch builds —
                # HIP is exposed through the same torch.cuda API surface.
                _model = SentenceTransformer(EMBEDDING_MODEL_NAME, device="cuda")
    return _model


def embed_text_sync(text: str) -> list[float]:
    model = _get_model()
    vector = model.encode(text, normalize_embeddings=True)
    return vector.tolist()


async def embed_text(text: str) -> list[float]:
    return await asyncio.to_thread(embed_text_sync, text)
