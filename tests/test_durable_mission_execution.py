from pathlib import Path


def test_mission_execution_api_uses_durable_queue():
    source = Path("server.ts").read_text(encoding="utf-8")
    route = source.split('app.post("/api/tasks/execute"', 1)[1].split(
        '// Inspect a task/mission with subtasks', 1
    )[0]

    assert 'await jobQueue.enqueueUnique(' in route
    assert '"autonomous_mission"' in route
    assert 'jobId: queued.job.id' in route
    assert 'deduplicated: queued.deduplicated' in route
    assert 'AgentOrchestrator.executeMission(missionId, safeOptions)' not in route


def test_autonomous_worker_resumes_existing_mission_id():
    source = Path("server.ts").read_text(encoding="utf-8")
    worker = source.split('jobQueue.registerWorker("autonomous_mission"', 1)[1].split(
        '// ==========================================\n// Phase 4', 1
    )[0]

    assert 'payload.missionId || ("autonomous-" + job.id)' in worker
    assert 'await AgentOrchestrator.executeMission(missionId' in worker


def test_unique_dispatch_waits_for_recovery_deduplicates_and_flushes():
    source = Path("server/queue.ts").read_text(encoding="utf-8")
    method = source.split('public async enqueueUnique', 1)[1].split(
        '\n  private recoverPersistedJobs()', 1
    )[0]

    assert 'await this.readyPromise' in method
    assert "job.type === type" in method
    assert "job.missionId === missionId" in method
    assert "job.status === 'waiting' || job.status === 'active'" in method
    assert "deduplicated: true" in method
    assert "await db.flush()" in method
    assert "deduplicated: false" in method


def test_all_background_job_types_use_durable_deduplicated_dispatch():
    source = Path("server.ts").read_text(encoding="utf-8")
    route = source.split('app.post("/api/jobs/enqueue"', 1)[1].split(
        'app.get("/api/jobs"', 1
    )[0]

    for job_type in (
        "mission_synthesis",
        "sandbox_test",
        "video_render",
        "github_sync",
        "autonomous_mission",
    ):
        assert f'"{job_type}"' in route
    assert "await jobQueue.enqueueUnique(" in route
    assert "deduplicated: queued.deduplicated" in route
    assert "jobQueue.enqueue(type, payload, { missionId })" not in route


def test_autonomous_worker_preserves_plan_and_mission_state_on_retry():
    source = Path("server.ts").read_text(encoding="utf-8")
    worker = source.split('jobQueue.registerWorker("autonomous_mission"', 1)[1].split(
        '// ==========================================\\n// Phase 4', 1
    )[0]

    assert "const existingMission = db.getMissionById(missionId)" in worker
    assert "const existingSubtasks = db.getSubtasks(missionId)" in worker
    assert "if (existingSubtasks.length === 0)" in worker
    assert "resuming persisted mission plan" in worker


def test_autonomous_worker_marks_queue_job_failed_when_mission_fails():
    source = Path("server.ts").read_text(encoding="utf-8")
    worker = source.split('jobQueue.registerWorker("autonomous_mission"', 1)[1].split(
        '// ==========================================\\n// Phase 4', 1
    )[0]

    assert 'finalMission.status !== "completed"' in worker
    assert "throw new Error(" in worker


def test_postgres_snapshot_writes_are_serialized():
    source = Path("server/db.ts").read_text(encoding="utf-8")
    assert "private postgresWriteChain: Promise<void> = Promise.resolve()" in source
    assert "private enqueuePostgresPersistence(): Promise<void>" in source
    assert "this.postgresWriteChain.then(() => persistPostgresState(this.data))" in source
    assert "this.enqueuePostgresPersistence()" in source
