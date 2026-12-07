"""Async API Load & Latency Benchmark Script.

Usage:
    python scripts/load_test.py --base-url http://127.0.0.1:8010 --requests 60 --concurrency 10
"""

from __future__ import annotations

import argparse
import asyncio
import json
import statistics
import time

import httpx


async def _worker(
    client: httpx.AsyncClient,
    queue: asyncio.Queue[str],
    latencies_ms: list[float],
    errors: list[str],
) -> None:
    while not queue.empty():
        try:
            endpoint = queue.get_nowait()
        except asyncio.QueueEmpty:
            break
        start = time.perf_counter()
        try:
            res = await client.get(endpoint)
            if res.status_code >= 400:
                errors.append(f"{endpoint} -> HTTP {res.status_code}")
        except Exception as exc:
            errors.append(f"{endpoint} -> {type(exc).__name__}")
        finally:
            latencies_ms.append((time.perf_counter() - start) * 1000.0)
            queue.task_done()


async def run_load_test(base_url: str, total_requests: int, concurrency: int) -> dict:
    endpoints = ["/api/health", "/api/ml/status", "/api/advisory/crops"]
    queue: asyncio.Queue[str] = asyncio.Queue()
    for idx in range(total_requests):
        await queue.put(endpoints[idx % len(endpoints)])

    latencies_ms: list[float] = []
    errors: list[str] = []
    started = time.perf_counter()

    async with httpx.AsyncClient(base_url=base_url, timeout=10.0) as client:
        workers = [
            asyncio.create_task(_worker(client, queue, latencies_ms, errors))
            for _ in range(max(1, concurrency))
        ]
        await asyncio.gather(*workers)

    elapsed_s = max(1e-6, time.perf_counter() - started)
    ordered = sorted(latencies_ms)
    p95_idx = min(len(ordered) - 1, int(0.95 * len(ordered))) if ordered else 0
    return {
        "base_url": base_url,
        "total_requests": total_requests,
        "concurrency": concurrency,
        "elapsed_seconds": round(elapsed_s, 3),
        "throughput_rps": round(len(latencies_ms) / elapsed_s, 2),
        "error_count": len(errors),
        "latency_ms": {
            "min": round(min(ordered), 2) if ordered else 0.0,
            "median": round(statistics.median(ordered), 2) if ordered else 0.0,
            "p95": round(ordered[p95_idx], 2) if ordered else 0.0,
            "max": round(max(ordered), 2) if ordered else 0.0,
        },
        "errors_sample": errors[:5],
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Run concurrent load benchmark against Soil Analytics API.")
    parser.add_argument("--base-url", default="http://127.0.0.1:8010")
    parser.add_argument("--requests", type=int, default=60)
    parser.add_argument("--concurrency", type=int, default=10)
    args = parser.parse_args()
    summary = asyncio.run(run_load_test(args.base_url, args.requests, args.concurrency))
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
