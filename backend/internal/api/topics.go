package api

import (
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/pvmarcon/axis/backend/internal/model"
)

func (s *Server) listTopics(subjectID string) ([]model.Topic, error) {
	query := `
		SELECT id, subject_id, title, status, next_review, due_date, today_queue, done_today, note_html, updated_at, created_at
		FROM topics
	`
	args := []any{}
	if subjectID != "" {
		query += ` WHERE subject_id = ?`
		args = append(args, subjectID)
	}
	query += ` ORDER BY updated_at DESC`

	rows, err := s.DB.Query(query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	topics := []model.Topic{}
	byID := map[string]int{}
	for rows.Next() {
		var t model.Topic
		var tq, dt int
		if err := rows.Scan(&t.ID, &t.SubjectID, &t.Title, &t.Status, &t.NextReview, &t.DueDate, &tq, &dt, &t.NoteHTML, &t.UpdatedAt, &t.CreatedAt); err != nil {
			return nil, err
		}
		t.TodayQueue = tq == 1
		t.DoneToday = dt == 1
		t.Resources = []model.Resource{}
		byID[t.ID] = len(topics)
		topics = append(topics, t)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	resRows, err := s.DB.Query(`SELECT id, topic_id, type, title, url, file_path, meta, size_bytes, COALESCE(NULLIF(updated_at, ''), created_at), created_at FROM resources ORDER BY created_at DESC`)
	if err != nil {
		return nil, err
	}
	defer resRows.Close()

	for resRows.Next() {
		var r model.Resource
		if err := resRows.Scan(&r.ID, &r.TopicID, &r.Type, &r.Title, &r.URL, &r.FilePath, &r.Meta, &r.SizeBytes, &r.UpdatedAt, &r.CreatedAt); err != nil {
			return nil, err
		}
		if idx, ok := byID[r.TopicID]; ok {
			topics[idx].Resources = append(topics[idx].Resources, r)
		}
	}

	return topics, resRows.Err()
}

func (s *Server) handleListTopics(w http.ResponseWriter, r *http.Request) {
	topics, err := s.listTopics(r.URL.Query().Get("subjectId"))
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, topics)
}

func (s *Server) handleCreateTopic(w http.ResponseWriter, r *http.Request) {
	var body struct {
		SubjectID  string `json:"subjectId"`
		Title      string `json:"title"`
		Status     string `json:"status"`
		DueDate    string `json:"dueDate"`
		TodayQueue *bool  `json:"todayQueue"`
	}
	if err := decodeJSON(r, &body); err != nil {
		writeError(w, http.StatusBadRequest, "JSON inválido")
		return
	}
	body.Title = strings.TrimSpace(body.Title)
	if body.SubjectID == "" || body.Title == "" {
		writeError(w, http.StatusBadRequest, "subjectId e title são obrigatórios")
		return
	}
	if body.Status == "" {
		body.Status = "A estudar"
	}
	if body.DueDate == "" {
		body.DueDate = "—"
	}
	todayQueue := true
	if body.TodayQueue != nil {
		todayQueue = *body.TodayQueue
	}

	id := "top-" + uuid.NewString()[:8]
	now := time.Now().UTC().Format(time.RFC3339Nano)
	initialHTML := fmt.Sprintf("<h1>%s</h1><p>Comece suas anotações aqui...</p>", body.Title)

	tqInt := 0
	if todayQueue {
		tqInt = 1
	}

	if _, err := s.DB.Exec(`
		INSERT INTO topics (id, subject_id, title, status, next_review, due_date, today_queue, done_today, note_html, updated_at, created_at)
		VALUES (?, ?, ?, ?, 'Sem agenda', ?, ?, 0, ?, ?, ?)
	`, id, body.SubjectID, body.Title, body.Status, body.DueDate, tqInt, initialHTML, now, now); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	writeJSON(w, http.StatusCreated, model.Topic{
		ID:         id,
		SubjectID:  body.SubjectID,
		Title:      body.Title,
		Status:     body.Status,
		NextReview: "Sem agenda",
		DueDate:    body.DueDate,
		TodayQueue: todayQueue,
		DoneToday:  false,
		NoteHTML:   initialHTML,
		Resources:  []model.Resource{},
		UpdatedAt:  now,
		CreatedAt:  now,
	})
}

func (s *Server) handleUpdateTopic(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	var body struct {
		Title      *string `json:"title"`
		Status     *string `json:"status"`
		NextReview *string `json:"nextReview"`
		DueDate    *string `json:"dueDate"`
		TodayQueue *bool   `json:"todayQueue"`
		DoneToday  *bool   `json:"doneToday"`
		NoteHTML   *string `json:"noteHtml"`
	}
	if err := decodeJSON(r, &body); err != nil {
		writeError(w, http.StatusBadRequest, "JSON inválido")
		return
	}

	now := time.Now().UTC().Format(time.RFC3339Nano)

	if body.Title != nil && strings.TrimSpace(*body.Title) != "" {
		_, _ = s.DB.Exec(`UPDATE topics SET title = ?, updated_at = ? WHERE id = ?`, strings.TrimSpace(*body.Title), now, id)
	}
	if body.Status != nil {
		_, _ = s.DB.Exec(`UPDATE topics SET status = ?, updated_at = ? WHERE id = ?`, *body.Status, now, id)
	}
	if body.NextReview != nil {
		_, _ = s.DB.Exec(`UPDATE topics SET next_review = ?, updated_at = ? WHERE id = ?`, *body.NextReview, now, id)
	}
	if body.DueDate != nil {
		_, _ = s.DB.Exec(`UPDATE topics SET due_date = ?, updated_at = ? WHERE id = ?`, *body.DueDate, now, id)
	}
	if body.TodayQueue != nil {
		v := 0
		if *body.TodayQueue {
			v = 1
		}
		_, _ = s.DB.Exec(`UPDATE topics SET today_queue = ?, updated_at = ? WHERE id = ?`, v, now, id)
	}
	if body.DoneToday != nil {
		v := 0
		if *body.DoneToday {
			v = 1
		}
		_, _ = s.DB.Exec(`UPDATE topics SET done_today = ?, updated_at = ? WHERE id = ?`, v, now, id)
	}
	if body.NoteHTML != nil {
		_, _ = s.DB.Exec(`UPDATE topics SET note_html = ?, updated_at = ? WHERE id = ?`, *body.NoteHTML, now, id)
	}

	topics, err := s.listTopics("")
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	for _, t := range topics {
		if t.ID == id {
			writeJSON(w, http.StatusOK, t)
			return
		}
	}
	writeError(w, http.StatusNotFound, "Tópico não encontrado")
}

func (s *Server) handleDeleteTopic(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if _, err := s.DB.Exec(`DELETE FROM topics WHERE id = ?`, id); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	s.recordTombstone("topics", id)
	w.WriteHeader(http.StatusNoContent)
}
