import asyncio
import json
import os
import re

import httpx
from fastapi import APIRouter, Depends, HTTPException, status

from app.core.config import get_settings
from app.core.deps import get_current_user
from app.models.user import User

router = APIRouter()
settings = get_settings()

# /opt/rocm is bind-mounted read-only from the host (see infra/docker-compose.yml) —
# the api image is plain python:3.11-slim and doesn't have the ROCm toolkit installed
# itself, so this points at the host's rocm-smi with a PATH fallback for any
# environment where it's already installed in the container/host directly.
ROCM_SMI_BIN = "/opt/rocm/bin/rocm-smi" if os.path.exists("/opt/rocm/bin/rocm-smi") else "rocm-smi"
ROCM_SMI_CMD = [ROCM_SMI_BIN, "--showuse", "--showmemuse", "--showpower", "--showtemp", "--json"]
MI300X_TOTAL_MEMORY_GB = 192.0
MI300X_POWER_LIMIT_W = 750.0


def _extract_number(payload: dict, *candidate_keys: str) -> float:
    for key in candidate_keys:
        if key in payload:
            match = re.search(r"[\d.]+", str(payload[key]))
            if match:
                return float(match.group())
    return 0.0


async def _read_rocm_smi() -> dict:
    try:
        proc = await asyncio.create_subprocess_exec(
            *ROCM_SMI_CMD,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, stderr = await asyncio.wait_for(proc.communicate(), timeout=5)
    except (FileNotFoundError, asyncio.TimeoutError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "rocm-smi is unavailable on this host. GPU telemetry only reports when "
                "the API is running on the AMD Developer Cloud MI300X instance."
            ),
        ) from exc

    if proc.returncode != 0:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"rocm-smi exited with an error: {stderr.decode().strip()}",
        )

    raw = json.loads(stdout.decode())
    gpu_key = next((key for key in raw if key.lower().startswith(("card", "gpu"))), None)
    if gpu_key is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="rocm-smi returned no GPU entries.",
        )
    return raw[gpu_key]


async def _read_vllm_throughput() -> float:
    metrics_url = settings.VLLM_BASE_URL.replace("/v1", "") + "/metrics"
    try:
        async with httpx.AsyncClient(timeout=3) as client:
            response = await client.get(metrics_url)
            response.raise_for_status()
    except httpx.HTTPError:
        return 0.0

    match = re.search(
        r"vllm:avg_generation_throughput_toks_per_s(?:\{[^}]*\})?\s+([\d.eE+-]+)",
        response.text,
    )
    return float(match.group(1)) if match else 0.0


@router.get("/gpu-stats")
async def gpu_stats(current_user: User = Depends(get_current_user)):
    gpu_data = await _read_rocm_smi()
    throughput = await _read_vllm_throughput()

    memory_used_pct = _extract_number(
        gpu_data, "GPU memory use (%)", "GPU Memory Allocated (VRAM%)"
    )
    memory_used_gb = round(MI300X_TOTAL_MEMORY_GB * memory_used_pct / 100, 1)

    return {
        "gpu_name": "AMD Instinct MI300X",
        "memory_used_gb": memory_used_gb,
        "memory_total_gb": MI300X_TOTAL_MEMORY_GB,
        "utilization_pct": _extract_number(gpu_data, "GPU use (%)"),
        "temperature_c": _extract_number(
            gpu_data,
            "Temperature (Sensor edge) (C)",
            "Temperature (Sensor junction) (C)",
        ),
        "power_draw_w": _extract_number(gpu_data, "Average Graphics Package Power (W)"),
        "power_limit_w": MI300X_POWER_LIMIT_W,
        "throughput_tokens_per_sec": throughput,
    }
