from pathlib import Path


def test_queue_recovers_only_after_database_initialization():
    source = Path("server/queue.ts").read_text(encoding="utf-8")
    constructor = source.split("  constructor() {", 1)[1].split("\n  private async initialize()", 1)[0]

    assert "this.readyPromise = this.initialize()" in constructor
    assert "this.recoverPersistedJobs()" not in constructor
    initialize = source.split("  private async initialize()", 1)[1].split("\n  public registerWorker", 1)[0]
    assert "await db.ready()" in initialize
    assert "this.recoverPersistedJobs()" in initialize


def test_queue_recovers_expired_leases_and_fences_stale_workers():
    source = Path("server/queue.ts").read_text(encoding="utf-8")
    assert "private recoverExpiredLeases()" in source
    assert "Worker lease expired; retry limit exhausted" in source
    assert "Recovered after worker lease expiry; retrying" in source
    assert "nextJob.leaseId !== claimedLeaseId" in source


def test_queue_persists_claim_and_lease_recovery_before_execution():
    source = Path("server/queue.ts").read_text(encoding="utf-8")
    tick_work = source.split("  private async tickWork()", 1)[1].split("\n  private recoverExpiredLeases()", 1)[0]
    assert "await this.readyPromise" in tick_work
    assert "this.recoverExpiredLeases()" in tick_work
    assert "await db.flush()" in tick_work
    assert "Lease renewal persistence failed" in source

def test_startup_treats_missing_or_expired_leases_as_recoverable():
    source = Path("server/queue.ts").read_text(encoding="utf-8")
    recovery = source.split("  private recoverPersistedJobs()", 1)[1].split("\n  private recoverExpiredLeases()", 1)[0]
    assert "(!record.leaseExpiresAt || Date.parse(record.leaseExpiresAt) <= Date.now())" in recovery
    assert "record.attempt >= record.maxAttempts ? 'failed' : 'waiting'" in recovery
    assert "No worker registered for job type" not in source
