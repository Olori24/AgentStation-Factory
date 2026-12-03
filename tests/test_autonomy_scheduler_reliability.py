from pathlib import Path


def test_scheduler_serializes_overlapping_tick_entry_points():
    source = Path("server/autonomy.ts").read_text(encoding="utf-8")
    tick_method = source.split("  private async tick() {", 1)[1].split("\n  private async tickWork()", 1)[0]

    assert "if (this.tickInFlight) return this.tickInFlight" in tick_method
    assert "this.tickInFlight = current" in tick_method
    assert "await current" in tick_method
    assert "this.tickInFlight === current" in tick_method


def test_autonomy_job_lease_has_timeout_grace_and_fenced_completion():
    source = Path("server/autonomy.ts").read_text(encoding="utf-8")
    claim_method = source.split("  private async run(jobId: string)", 1)[1].split("\n  private async local(", 1)[0]

    assert "TIMEOUT_MS + 15000" in claim_method
    assert "WHERE id=${jobId} AND lease_id=${lease}" in claim_method
    assert "lease_expires_at=NULL" in claim_method


def test_expired_autonomy_leases_are_requeued_or_failed_by_attempt_limit():
    source = Path("server/autonomy.ts").read_text(encoding="utf-8")
    tick_work = source.split("  private async tickWork() {", 1)[1].split("\n  private async dispatch(", 1)[0]

    assert "WHERE status='active' AND lease_expires_at IS NOT NULL AND lease_expires_at < now()" in tick_work
    assert "attempt >= max_attempts THEN 'failed' ELSE 'waiting'" in tick_work
    assert "lease_id=NULL, lease_expires_at=NULL" in tick_work
