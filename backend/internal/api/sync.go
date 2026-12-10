package api

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/pvmarcon/axis/backend/internal/model"
)

var allowedSyncEntities = map[string]string{
	"subjects":       "subjects",
	"topics":         "topics",
	"resources":      "resources",
	"flashcards":     "flashcards",
	"inbox_items":    "inbox_items",
	"deadlines":      "deadlines",
	"study_sessions": "study_sessions",
}

func (s *Server) recordTombstone(entity, id string) {
	now := time.Now().UTC().Format(time.RFC3339Nano)
	_, _ = s.DB.Exec(`INSERT OR REPLACE INTO tombstones (entity, id, deleted_at) VALUES (?, ?, ?)`, entity, id, now)
}

func (s *Server) listTombstones() ([]model.Tombstone, error) {
	rows, err := s.DB.Query(`SELECT entity, id, deleted_at FROM tombstones`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.Tombstone{}
	for rows.Next() {
		var tb model.Tombstone
		if err := rows.Scan(&tb.Entity, &tb.ID, &tb.DeletedAt); err != nil {
			return nil, err
		}
		out = append(out, tb)
	}
	return out, rows.Err()
}

func (s *Server) listAllSessions() ([]model.StudySession, error) {
	rows, err := s.DB.Query(`
		SELECT
			ss.id,
			COALESCE(ss.topic_id, ''),
			COALESCE(t.title, 'Foco livre'),
			COALESCE(ss.subject_id, ''),
			COALESCE(sub.name, 'Geral'),
			ss.duration_min,
			ss.mode,
			ss.started_at,
			COALESCE(NULLIF(ss.updated_at, ''), ss.started_at)
		FROM study_sessions ss
		LEFT JOIN topics t ON t.id = ss.topic_id
		LEFT JOIN subjects sub ON sub.id = ss.subject_id
		ORDER BY ss.started_at DESC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []model.StudySession{}
	for rows.Next() {
		var ss model.StudySession
		if err := rows.Scan(&ss.ID, &ss.TopicID, &ss.TopicTitle, &ss.SubjectID, &ss.SubjectName, &ss.DurationMin, &ss.Mode, &ss.StartedAt, &ss.UpdatedAt); err != nil {
			return nil, err
		}
		out = append(out, ss)
	}
	return out, rows.Err()
}

func isNewer(candidate, existing string) bool {
	if candidate == "" {
		return false
	}
	if existing == "" {
		return true
	}
	ct, errC := parseFlexibleTime(candidate)
	et, errE := parseFlexibleTime(existing)
	if errC == nil && errE == nil {
		return ct.After(et)
	}
	return candidate > existing
}

func parseFlexibleTime(v string) (time.Time, error) {
	if t, err := time.Parse(time.RFC3339Nano, v); err == nil {
		return t, nil
	}
	return time.Parse(time.RFC3339, v)
}

func tombstoneAt(tx *sql.Tx, entity, id string) string {
	var ts string
	_ = tx.QueryRow(`SELECT deleted_at FROM tombstones WHERE entity = ? AND id = ?`, entity, id).Scan(&ts)
	return ts
}

func existingUpdatedAt(tx *sql.Tx, table, id string) (string, bool) {
	var ts string
	err := tx.QueryRow(`SELECT COALESCE(NULLIF(updated_at, ''), created_at) FROM `+table+` WHERE id = ?`, id).Scan(&ts)
	if err != nil {
		return "", false
	}
	return ts, true
}

func (s *Server) handleSync(w http.ResponseWriter, r *http.Request) {
	var req model.SyncRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Payload de sincronização inválido")
		return
	}

	now := time.Now().UTC().Format(time.RFC3339Nano)
	tx, err := s.DB.Begin()
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	defer tx.Rollback()

	// 1. Apply incoming tombstones first (only if newer than local row)
	for _, tb := range req.Tombstones {
		table, ok := allowedSyncEntities[tb.Entity]
		if !ok || tb.ID == "" {
			continue
		}
		delAt := tb.DeletedAt
		if delAt == "" {
			delAt = now
		}
		prevDel := tombstoneAt(tx, tb.Entity, tb.ID)
		if isNewer(delAt, prevDel) {
			_, _ = tx.Exec(`INSERT OR REPLACE INTO tombstones (entity, id, deleted_at) VALUES (?, ?, ?)`, tb.Entity, tb.ID, delAt)
		}
		// Delete row if tombstone is newer than row's updated_at
		var rowTS string
		col := "COALESCE(NULLIF(updated_at, ''), created_at)"
		if table == "study_sessions" {
			col = "COALESCE(NULLIF(updated_at, ''), started_at)"
		}
		if err := tx.QueryRow(`SELECT `+col+` FROM `+table+` WHERE id = ?`, tb.ID).Scan(&rowTS); err == nil {
			if isNewer(delAt, rowTS) {
				_, _ = tx.Exec(`DELETE FROM `+table+` WHERE id = ?`, tb.ID)
			}
		}
	}

	// 2. Merge Settings (LWW)
	if req.Settings != nil {
		var curTS string
		_ = tx.QueryRow(`SELECT value FROM settings WHERE key = 'settings_updated_at'`).Scan(&curTS)
		inTS := req.Settings.UpdatedAt
		if inTS == "" {
			inTS = now
		}
		if isNewer(inTS, curTS) {
			if strings.TrimSpace(req.Settings.UserName) != "" {
				_, _ = tx.Exec(`INSERT OR REPLACE INTO settings (key, value) VALUES ('user_name', ?)`, strings.TrimSpace(req.Settings.UserName))
			}
			if req.Settings.DailyGoalMin >= 15 {
				_, _ = tx.Exec(`INSERT OR REPLACE INTO settings (key, value) VALUES ('daily_goal_min', ?)`, fmt.Sprintf("%d", req.Settings.DailyGoalMin))
			}
			if req.Settings.Onboarded {
				_, _ = tx.Exec(`INSERT OR REPLACE INTO settings (key, value) VALUES ('onboarded', 'true')`)
			}
			_, _ = tx.Exec(`INSERT OR REPLACE INTO settings (key, value) VALUES ('settings_updated_at', ?)`, inTS)
		}
	}

	// 3. Merge Subjects
	for _, sub := range req.Subjects {
		if sub.ID == "" || strings.TrimSpace(sub.Name) == "" {
			continue
		}
		upd := fallbackTS(sub.UpdatedAt, sub.CreatedAt, now)
		crt := fallbackTS(sub.CreatedAt, upd, now)
		if delAt := tombstoneAt(tx, "subjects", sub.ID); delAt != "" && !isNewer(upd, delAt) {
			continue
		}
		if curTS, exists := existingUpdatedAt(tx, "subjects", sub.ID); exists && !isNewer(upd, curTS) {
			continue
		}
		mods := sub.Modules
		if len(mods) == 0 {
			mods = []string{"Notas", "PDFs"}
		}
		modBytes, _ := json.Marshal(mods)
		goal := sub.WeeklyGoalH
		if goal <= 0 {
			goal = 4
		}
		cat := sub.Category
		if cat == "" {
			cat = "Faculdade"
		}
		_, _ = tx.Exec(`
			INSERT INTO subjects (id, name, category, weekly_goal_h, modules_json, updated_at, created_at)
			VALUES (?, ?, ?, ?, ?, ?, ?)
			ON CONFLICT(id) DO UPDATE SET
				name = excluded.name,
				category = excluded.category,
				weekly_goal_h = excluded.weekly_goal_h,
				modules_json = excluded.modules_json,
				updated_at = excluded.updated_at
		`, sub.ID, strings.TrimSpace(sub.Name), cat, goal, string(modBytes), upd, crt)
	}

	// 4. Merge Topics & their non-file Resources
	for _, t := range req.Topics {
		if t.ID == "" || t.SubjectID == "" || strings.TrimSpace(t.Title) == "" {
			continue
		}
		upd := fallbackTS(t.UpdatedAt, t.CreatedAt, now)
		crt := fallbackTS(t.CreatedAt, upd, now)
		if delAt := tombstoneAt(tx, "topics", t.ID); delAt != "" && !isNewer(upd, delAt) {
			continue
		}
		if curTS, exists := existingUpdatedAt(tx, "topics", t.ID); !exists || isNewer(upd, curTS) {
			tq, dt := 0, 0
			if t.TodayQueue {
				tq = 1
			}
			if t.DoneToday {
				dt = 1
			}
			status := t.Status
			if status == "" {
				status = "A estudar"
			}
			nextRev := t.NextReview
			if nextRev == "" {
				nextRev = "Sem agenda"
			}
			due := t.DueDate
			if due == "" {
				due = "—"
			}
			_, _ = tx.Exec(`
				INSERT INTO topics (id, subject_id, title, status, next_review, due_date, today_queue, done_today, note_html, updated_at, created_at)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
				ON CONFLICT(id) DO UPDATE SET
					subject_id = excluded.subject_id,
					title = excluded.title,
					status = excluded.status,
					next_review = excluded.next_review,
					due_date = excluded.due_date,
					today_queue = excluded.today_queue,
					done_today = excluded.done_today,
					note_html = excluded.note_html,
					updated_at = excluded.updated_at
			`, t.ID, t.SubjectID, strings.TrimSpace(t.Title), status, nextRev, due, tq, dt, t.NoteHTML, upd, crt)
		}

		for _, res := range t.Resources {
			if res.ID == "" || res.Title == "" {
				continue
			}
			rUpd := fallbackTS(res.UpdatedAt, res.CreatedAt, now)
			rCrt := fallbackTS(res.CreatedAt, rUpd, now)
			if delAt := tombstoneAt(tx, "resources", res.ID); delAt != "" && !isNewer(rUpd, delAt) {
				continue
			}
			if curTS, exists := existingUpdatedAt(tx, "resources", res.ID); exists && !isNewer(rUpd, curTS) {
				continue
			}
			_, _ = tx.Exec(`
				INSERT INTO resources (id, topic_id, type, title, url, file_path, meta, size_bytes, updated_at, created_at)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
				ON CONFLICT(id) DO UPDATE SET
					title = excluded.title,
					url = excluded.url,
					meta = excluded.meta,
					updated_at = excluded.updated_at
			`, res.ID, t.ID, res.Type, res.Title, res.URL, res.FilePath, res.Meta, res.SizeBytes, rUpd, rCrt)
		}
	}

	// 5. Merge Flashcards
	for _, c := range req.Flashcards {
		if c.ID == "" || c.TopicID == "" || c.SubjectID == "" || strings.TrimSpace(c.Front) == "" {
			continue
		}
		upd := fallbackTS(c.UpdatedAt, c.CreatedAt, now)
		crt := fallbackTS(c.CreatedAt, upd, now)
		if delAt := tombstoneAt(tx, "flashcards", c.ID); delAt != "" && !isNewer(upd, delAt) {
			continue
		}
		if curTS, exists := existingUpdatedAt(tx, "flashcards", c.ID); exists && !isNewer(upd, curTS) {
			continue
		}
		ease := c.EaseFactor
		if ease < 1.3 {
			ease = 2.5
		}
		nextAt := fallbackTS(c.NextReviewAt, crt, now)
		_, _ = tx.Exec(`
			INSERT INTO flashcards (id, subject_id, topic_id, front, back, interval_days, ease_factor, reps, lapses, next_review_at, updated_at, created_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
			ON CONFLICT(id) DO UPDATE SET
				front = excluded.front,
				back = excluded.back,
				interval_days = excluded.interval_days,
				ease_factor = excluded.ease_factor,
				reps = excluded.reps,
				lapses = excluded.lapses,
				next_review_at = excluded.next_review_at,
				updated_at = excluded.updated_at
		`, c.ID, c.SubjectID, c.TopicID, c.Front, c.Back, c.IntervalDays, ease, c.Reps, c.Lapses, nextAt, upd, crt)
	}

	// 6. Merge Inbox Items
	for _, it := range req.Inbox {
		if it.ID == "" || strings.TrimSpace(it.Title) == "" {
			continue
		}
		upd := fallbackTS(it.UpdatedAt, it.CreatedAt, now)
		crt := fallbackTS(it.CreatedAt, upd, now)
		if delAt := tombstoneAt(tx, "inbox_items", it.ID); delAt != "" && !isNewer(upd, delAt) {
			continue
		}
		if curTS, exists := existingUpdatedAt(tx, "inbox_items", it.ID); exists && !isNewer(upd, curTS) {
			continue
		}
		_, _ = tx.Exec(`
			INSERT INTO inbox_items (id, type, title, url, meta, updated_at, created_at)
			VALUES (?, ?, ?, ?, ?, ?, ?)
			ON CONFLICT(id) DO UPDATE SET
				title = excluded.title,
				url = excluded.url,
				meta = excluded.meta,
				updated_at = excluded.updated_at
		`, it.ID, it.Type, it.Title, it.URL, it.Meta, upd, crt)
	}

	// 7. Merge Deadlines
	for _, d := range req.Deadlines {
		if d.ID == "" || d.SubjectID == "" || strings.TrimSpace(d.Title) == "" {
			continue
		}
		upd := fallbackTS(d.UpdatedAt, d.CreatedAt, now)
		crt := fallbackTS(d.CreatedAt, upd, now)
		if delAt := tombstoneAt(tx, "deadlines", d.ID); delAt != "" && !isNewer(upd, delAt) {
			continue
		}
		if curTS, exists := existingUpdatedAt(tx, "deadlines", d.ID); exists && !isNewer(upd, curTS) {
			continue
		}
		urg, dn := 0, 0
		if d.Urgent {
			urg = 1
		}
		if d.Done {
			dn = 1
		}
		_, _ = tx.Exec(`
			INSERT INTO deadlines (id, subject_id, title, due_label, type, urgent, done, updated_at, created_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
			ON CONFLICT(id) DO UPDATE SET
				title = excluded.title,
				due_label = excluded.due_label,
				type = excluded.type,
				urgent = excluded.urgent,
				done = excluded.done,
				updated_at = excluded.updated_at
		`, d.ID, d.SubjectID, d.Title, d.DueLabel, d.Type, urg, dn, upd, crt)
	}

	// 8. Merge Study Sessions (append-only by ID)
	for _, ss := range req.Sessions {
		if ss.ID == "" || ss.DurationMin <= 0 {
			continue
		}
		started := fallbackTS(ss.StartedAt, now, now)
		upd := fallbackTS(ss.UpdatedAt, started, now)
		if delAt := tombstoneAt(tx, "study_sessions", ss.ID); delAt != "" && !isNewer(upd, delAt) {
			continue
		}
		_, _ = tx.Exec(`
			INSERT OR IGNORE INTO study_sessions (id, topic_id, subject_id, duration_min, mode, started_at, updated_at)
			VALUES (?, NULLIF(?, ''), NULLIF(?, ''), ?, ?, ?, ?)
		`, ss.ID, ss.TopicID, ss.SubjectID, ss.DurationMin, ss.Mode, started, upd)
	}

	if err := tx.Commit(); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	boot, err := s.buildBootstrap()
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, boot)
}

func fallbackTS(primary, secondary, def string) string {
	if primary != "" {
		return primary
	}
	if secondary != "" {
		return secondary
	}
	return def
}
