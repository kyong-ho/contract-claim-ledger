CREATE TABLE IF NOT EXISTS ledger_revision (id INTEGER PRIMARY KEY CHECK(id=1),version INTEGER NOT NULL,initialized INTEGER NOT NULL);
--> statement-breakpoint
INSERT OR IGNORE INTO ledger_revision(id,version,initialized) VALUES(1,0,0);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS ledger_kv (key TEXT PRIMARY KEY,kind TEXT NOT NULL,scope TEXT NOT NULL DEFAULT '',value TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ledger_kv_kind_scope ON ledger_kv(kind,scope);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS ledger_guard (id INTEGER PRIMARY KEY CHECK(id=1),expected INTEGER NOT NULL);
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS ledger_guard_check BEFORE INSERT ON ledger_guard WHEN NEW.expected != (SELECT version FROM ledger_revision WHERE id=1) BEGIN SELECT RAISE(ABORT,'ledger_write_conflict'); END;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS ledger_limits (key TEXT PRIMARY KEY,n INTEGER NOT NULL,until_at INTEGER NOT NULL);
