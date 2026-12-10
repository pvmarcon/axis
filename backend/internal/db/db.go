package db

import (
	"database/sql"
	"fmt"
	"os"

	_ "modernc.org/sqlite"
)

func Open(dbPath, uploadsDir string) (*sql.DB, error) {
	if err := os.MkdirAll(uploadsDir, 0o755); err != nil {
		return nil, fmt.Errorf("create uploads dir: %w", err)
	}

	dsn := fmt.Sprintf("file:%s?_pragma=journal_mode(WAL)&_pragma=busy_timeout(5000)&_pragma=foreign_keys(ON)", dbPath)
	conn, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, fmt.Errorf("open sqlite: %w", err)
	}

	// Single writer pool avoids SQLITE_BUSY under concurrent Go requests
	conn.SetMaxOpenConns(1)

	if err := conn.Ping(); err != nil {
		return nil, fmt.Errorf("ping sqlite: %w", err)
	}

	if err := migrate(conn); err != nil {
		return nil, fmt.Errorf("migrate sqlite: %w", err)
	}

	return conn, nil
}

func migrate(conn *sql.DB) error {
	schema := `
	CREATE TABLE IF NOT EXISTS settings (
		key TEXT PRIMARY KEY,
		value TEXT NOT NULL
	);

	CREATE TABLE IF NOT EXISTS subjects (
		id TEXT PRIMARY KEY,
		name TEXT NOT NULL,
		category TEXT NOT NULL DEFAULT 'Faculdade',
		weekly_goal_h REAL NOT NULL DEFAULT 4,
		modules_json TEXT NOT NULL DEFAULT '["Notas","PDFs"]',
		created_at TEXT NOT NULL
	);

	CREATE TABLE IF NOT EXISTS topics (
		id TEXT PRIMARY KEY,
		subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
		title TEXT NOT NULL,
		status TEXT NOT NULL DEFAULT 'A estudar',
		next_review TEXT NOT NULL DEFAULT 'Sem agenda',
		due_date TEXT NOT NULL DEFAULT '—',
		today_queue INTEGER NOT NULL DEFAULT 0,
		done_today INTEGER NOT NULL DEFAULT 0,
		note_html TEXT NOT NULL DEFAULT '',
		updated_at TEXT NOT NULL,
		created_at TEXT NOT NULL
	);

	CREATE TABLE IF NOT EXISTS resources (
		id TEXT PRIMARY KEY,
		topic_id TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
		type TEXT NOT NULL DEFAULT 'LINK',
		title TEXT NOT NULL,
		url TEXT NOT NULL DEFAULT '',
		file_path TEXT NOT NULL DEFAULT '',
		meta TEXT NOT NULL DEFAULT '',
		size_bytes INTEGER NOT NULL DEFAULT 0,
		created_at TEXT NOT NULL
	);

	CREATE TABLE IF NOT EXISTS flashcards (
		id TEXT PRIMARY KEY,
		subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
		topic_id TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
		front TEXT NOT NULL,
		back TEXT NOT NULL,
		interval_days REAL NOT NULL DEFAULT 0,
		ease_factor REAL NOT NULL DEFAULT 2.5,
		reps INTEGER NOT NULL DEFAULT 0,
		lapses INTEGER NOT NULL DEFAULT 0,
		next_review_at TEXT NOT NULL,
		created_at TEXT NOT NULL
	);

	CREATE TABLE IF NOT EXISTS inbox_items (
		id TEXT PRIMARY KEY,
		type TEXT NOT NULL DEFAULT 'NOTA',
		title TEXT NOT NULL,
		url TEXT NOT NULL DEFAULT '',
		meta TEXT NOT NULL DEFAULT '',
		created_at TEXT NOT NULL
	);

	CREATE TABLE IF NOT EXISTS deadlines (
		id TEXT PRIMARY KEY,
		subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
		title TEXT NOT NULL,
		due_label TEXT NOT NULL DEFAULT 'Próx. semana',
		type TEXT NOT NULL DEFAULT 'Entrega',
		urgent INTEGER NOT NULL DEFAULT 0,
		done INTEGER NOT NULL DEFAULT 0,
		created_at TEXT NOT NULL
	);

	CREATE TABLE IF NOT EXISTS study_sessions (
		id TEXT PRIMARY KEY,
		topic_id TEXT REFERENCES topics(id) ON DELETE SET NULL,
		subject_id TEXT REFERENCES subjects(id) ON DELETE SET NULL,
		duration_min INTEGER NOT NULL,
		mode TEXT NOT NULL DEFAULT 'Pomodoro',
		started_at TEXT NOT NULL
	);

	CREATE INDEX IF NOT EXISTS idx_topics_subject ON topics(subject_id);
	CREATE INDEX IF NOT EXISTS idx_resources_topic ON resources(topic_id);
	CREATE INDEX IF NOT EXISTS idx_flashcards_due ON flashcards(next_review_at);
	CREATE INDEX IF NOT EXISTS idx_sessions_started ON study_sessions(started_at);
	`
	_, err := conn.Exec(schema)
	return err
}
