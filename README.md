# SovereignRAG

Confidential document intelligence for regulated enterprises (legal, finance,
healthcare) that runs **entirely on your own AMD ROCm infrastructure** —
LLM inference, embeddings, and vector search never leave the box. No OpenAI,
no Anthropic, no external inference API of any kind.

Built for the [AMD Developer Hackathon: ACT II](https://lablab.ai/ai-hackathons/amd-developer-hackathon-act-ii)
(AMD x lablab.ai). Shipped as open source because the point stands regardless
of any one event's deadline: enterprises with confidential data need an AI
stack they can fully own, and AMD Instinct MI300X's 192GB HBM3 makes a
full open-weight model + long context fit on a single GPU.

## What it does

Upload documents (PDF/DOCX/TXT), ask questions grounded in them, get
streamed answers with citations back to the exact source page — all served
by a self-hosted Llama-3.1-8B-Instruct via vLLM on ROCm, with a self-hosted
embedding model (BAAI/bge-base-en-v1.5) for retrieval. Multi-tenant, JWT
auth, per-tenant audit log of every query for compliance.

## Architecture

```
apps/
  web/     Next.js 14 (App Router) — dashboard, chat, document vault, audit log,
           live GPU telemetry. Dark-mode enterprise UI (design pulled from
           Google Stitch, tokens in tailwind.config.ts).
  api/     FastAPI — auth, documents, RAG query (SSE streaming), audit log,
           GPU telemetry (rocm-smi + vLLM metrics).
infra/
  docker-compose.yml         Postgres, Redis, Qdrant, vLLM, api, worker, web.
  amd-devcloud/
    provision.sh             Run on the GPU host: checks ROCm, installs Docker
                              if missing, builds, brings the stack up, waits
                              for vLLM to finish loading the model, smoke-tests.
    deploy-from-local.sh     Run from your dev machine: tars the repo, ships it
                              to the GPU host over SSH, invokes provision.sh.
```

**Data flow**: browser → Next.js (proxies `/api/v1/*` to FastAPI) → FastAPI →
Postgres (metadata/audit) + Qdrant (vectors) + vLLM (inference, OpenAI-compatible
API pointed at `http://vllm:8001/v1`, never `api.openai.com`).

Document ingestion is async: upload returns immediately, an RQ worker parses
the file, chunks it, embeds each chunk locally, and upserts into Qdrant.

## Tech stack

| Layer | Choice |
|---|---|
| LLM serving | vLLM (ROCm build) — Llama-3.1-8B-Instruct |
| Embeddings | sentence-transformers, BAAI/bge-base-en-v1.5, `device="cuda"` (the correct string on ROCm PyTorch builds) |
| Vector DB | Qdrant (self-hosted) |
| Relational DB | PostgreSQL |
| Queue | Redis + RQ |
| Backend | FastAPI (Python 3.11, async) |
| Frontend | Next.js 14 + Tailwind, standalone Docker output |

## Running it

You need an AMD ROCm host (MI300X or similar) with Docker for the real
inference path — see [`infra/amd-devcloud/`](infra/amd-devcloud/). Without a
ROCm host, the frontend and every non-GPU backend route still run fine for
UI/API development.

### Full deploy (on a ROCm host)

```bash
cp .env.example .env   # fill in POSTGRES_PASSWORD, HF_TOKEN, JWT_SECRET, CORS_ORIGINS
./infra/amd-devcloud/provision.sh
```

Or from your local machine, targeting a fresh GPU host over SSH:

```bash
./infra/amd-devcloud/deploy-from-local.sh <host-ip> [ssh-user]
```

`HF_TOKEN` needs read access to `meta-llama/Llama-3.1-8B-Instruct` on
HuggingFace (accept the gated-model license there first).

### Frontend only, no backend

```bash
cd apps/web
npm install
npm run dev
```

Visit `http://localhost:3000` — the UI renders fully; API-dependent screens
show a clear "can't reach the API" state instead of silently failing.

### Backend import/syntax check, no GPU/DB required

```bash
cd apps/api
python -m venv .venv && source .venv/Scripts/activate  # or bin/activate on Linux/Mac
pip install -r requirements.txt
python -c "from app.main import app; print('OK')"
```

## Known gaps / honest limitations

- **No Alembic migrations** — schema is created via SQLAlchemy's
  `Base.metadata.create_all` on startup. Fine for a single-deploy demo, not
  for iterating on schema changes in production.
- **No real PDF viewer** — citations show the retrieved text chunk, not a
  rendered PDF page with a highlight overlay. Functionally equivalent for
  verifying answers, just not visually the same as the original Stitch mock.
- **Single embedding/inference model** — no per-tenant model choice, no
  70B+ option wired up yet (though MI300X's 192GB HBM3 has headroom for one).
- **`api`/`worker` containers need GPU device passthrough** (`/dev/kfd`,
  `/dev/dri`) since embeddings run inside them, not just inside the `vllm`
  container — already configured in `docker-compose.yml`, just worth knowing
  if you're adapting this for a CPU-only or non-ROCm environment.

## License

MIT — see [LICENSE](LICENSE). Use it, fork it, ship it.
