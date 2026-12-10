package api

import (
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/pvmarcon/axis/backend/internal/model"
)

func (s *Server) listDeadlines() ([]model.Deadline, error) {
	rows, err := s.DB.Query(`
		SELECT id, subject_id, title, due_label, type, urgent, done, COALESCE(NULLIF(updated_at, ''), created_at), created_at
		FROM deadlines
		ORDER BY done ASC, urgent DESC, created_at DESC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := []model.Deadline{}
	for rows.Next() {
		var d model.Deadline
		var urg, dn int
		if err := rows.Scan(&d.ID, &d.SubjectID, &d.Title, &d.DueLabel, &d.Type, &urg, &dn, &d.UpdatedAt, &d.CreatedAt); err != nil {
			return nil, err
		}
		d.Urgent = urg == 1
		d.Done = dn == 1
		list = append(list, d)
	}
	return list, rows.Err()
}

func (s *Server) handleListDeadlines(w http.ResponseWriter, r *http.Request) {
	list, err := s.listDeadlines()
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, list)
}

func (s *Server) handleCreateDeadline(w http.ResponseWriter, r *http.Request) {
	var body struct {
		SubjectID string `json:"subjectId"`
		Title     string `json:"title"`
		DueLabel  string `json:"date"`
		Type      string `json:"type"`
		Urgent    bool   `json:"urgent"`
	}
	if err := decodeJSON(r, &body); err != nil {
		writeError(w, http.StatusBadRequest, "JSON inválido")
		return
	}
	body.Title = strings.TrimSpace(body.Title)
	if body.Title == "" || body.SubjectID == "" {
		writeError(w, http.StatusBadRequest, "subjectId e title são obrigatórios")
		return
	}
	if body.DueLabel == "" {
		body.DueLabel = "Próx. semana"
	}
	if body.Type == "" {
		body.Type = "Entrega"
	}

	id := "dl-" + uuid.NewString()[:8]
	now := time.Now().UTC().Format(time.RFC3339Nano)
	urg := 0
	if body.Urgent {
		urg = 1
	}

	if _, err := s.DB.Exec(
		`INSERT INTO deadlines (id, subject_id, title, due_label, type, urgent, done, updated_at, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
		id, body.SubjectID, body.Title, body.DueLabel, body.Type, urg, now, now,
	); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	writeJSON(w, http.StatusCreated, model.Deadline{
		ID:        id,
		SubjectID: body.SubjectID,
		Title:     body.Title,
		DueLabel:  body.DueLabel,
		Type:      body.Type,
		Urgent:    body.Urgent,
		Done:      false,
		UpdatedAt: now,
		CreatedAt: now,
	})
}

func (s *Server) handleUpdateDeadline(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	var body struct {
		Title    *string `json:"title"`
		DueLabel *string `json:"date"`
		Urgent   *bool   `json:"urgent"`
		Done     *bool   `json:"done"`
	}
	if err := decodeJSON(r, &body); err != nil {
		writeError(w, http.StatusBadRequest, "JSON inválido")
		return
	}
	now := time.Now().UTC().Format(time.RFC3339Nano)
	if body.Title != nil && strings.TrimSpace(*body.Title) != "" {
		_, _ = s.DB.Exec(`UPDATE deadlines SET title = ?, updated_at = ? WHERE id = ?`, strings.TrimSpace(*body.Title), now, id)
	}
	if body.DueLabel != nil {
		_, _ = s.DB.Exec(`UPDATE deadlines SET due_label = ?, updated_at = ? WHERE id = ?`, *body.DueLabel, now, id)
	}
	if body.Urgent != nil {
		v := 0
		if *body.Urgent {
			v = 1
		}
		_, _ = s.DB.Exec(`UPDATE deadlines SET urgent = ?, updated_at = ? WHERE id = ?`, v, now, id)
	}
	if body.Done != nil {
		v := 0
		if *body.Done {
			v = 1
		}
		_, _ = s.DB.Exec(`UPDATE deadlines SET done = ?, updated_at = ? WHERE id = ?`, v, now, id)
	}

	list, err := s.listDeadlines()
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	for _, d := range list {
		if d.ID == id {
			writeJSON(w, http.StatusOK, d)
			return
		}
	}
	writeError(w, http.StatusNotFound, "Prazo não encontrado")
}

func (s *Server) handleDeleteDeadline(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if _, err := s.DB.Exec(`DELETE FROM deadlines WHERE id = ?`, id); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	s.recordTombstone("deadlines", id)
	w.WriteHeader(http.StatusNoContent)
}
