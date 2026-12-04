from pathlib import Path


def test_enzonic_worker_job_type_is_registered_and_opt_in():
    queue = Path("server/queue.ts").read_text(encoding="utf-8")
    server = Path("server.ts").read_text(encoding="utf-8")
    client = Path("server/enzonicWorker.ts").read_text(encoding="utf-8")
    assert "'enzonic_ai'" in queue
    assert '"enzonic_ai"' in server
    assert 'jobQueue.registerWorker("enzonic_ai"' in server
    assert 'ENZONIC_WORKER_URL' in client
    assert 'ENZONIC_WORKER_TOKEN' in client
    assert 'workerUrl.protocol !== "https:"' in client


def test_enzonic_client_signs_requests_and_uses_stable_idempotency_key():
    client = Path("server/enzonicWorker.ts").read_text(encoding="utf-8")
    worker = Path("workers/enzonic/index.js").read_text(encoding="utf-8")
    assert 'createHmac("sha256"' in client
    assert 'requestId: job.id' in client
    assert 'x-agentstation-signature' in worker
    assert 'requests.get(requestId)' in worker
    assert 'timingSafeEqual' in worker


def test_enzonic_worker_requires_ai_provider_and_never_runs_unsigned_jobs():
    worker = Path("workers/enzonic/index.js").read_text(encoding="utf-8")
    assert 'if (!TOKEN) return false' in worker
    assert 'if (!apiKey) throw new Error("AI provider is not configured' in worker
    assert 'AbortSignal.timeout(60000)' in worker
    assert '"x-goog-api-key": apiKey' in worker
    assert "MAX_CONCURRENT_JOBS = 2" in worker
    assert "MAX_BODY = 64 * 1024" in worker
    assert "Buffer.concat(chunks, bodyBytes).toString(\"utf8\")" in worker
    assert 'url.pathname === "/ready"' in worker
    assert 'GEMINI_API_KEY' in worker


def test_enzonic_worker_source_passes_node_syntax_check():
    import subprocess

    result = subprocess.run(["node", "--check", "workers/enzonic/index.js"], capture_output=True, text=True)
    assert result.returncode == 0, result.stderr


def test_agentstation_readiness_checks_durable_database_without_exposing_details():
    server = Path("server.ts").read_text(encoding="utf-8")
    assert 'req.path === "/ready"' in server
    assert 'app.get("/api/ready"' in server
    assert "await db.ready()" in server
    assert 'status: "not_ready", database: "unavailable"' in server
    assert 'status: "ready", database: "ready"' in server
