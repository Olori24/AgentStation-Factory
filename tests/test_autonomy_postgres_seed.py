from pathlib import Path


def test_postgres_autonomy_seeds_defaults_when_database_is_empty():
    source = Path("server/autonomy.ts").read_text(encoding="utf-8")
    list_method = source.split("  async list() {", 1)[1].split("\n  async create(", 1)[0]

    assert "let rows = await db`SELECT * FROM autonomy_goals ORDER BY created_at`;" in list_method
    assert "if (rows.length === 0)" in list_method
    assert "INSERT INTO autonomy_goals" in list_method
    assert "ON CONFLICT (id) DO NOTHING" in list_method
    assert "rows = await db`SELECT * FROM autonomy_goals ORDER BY created_at`;" in list_method


def test_manual_goal_trigger_uses_durable_queue_when_postgres_is_configured():
    source = Path("server/autonomy.ts").read_text(encoding="utf-8")
    trigger_method = source.split("  async triggerGoalNow(", 1)[1].split("\n  async tickOnce(", 1)[0]

    assert "const g = (await this.list()).find" in trigger_method
    assert "if (await getSql())" in trigger_method
    assert "await this.dispatch(immediate)" in trigger_method
    assert "await this.local(g)" in trigger_method
