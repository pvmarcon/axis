package api

import (
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/pvmarcon/axis/backend/internal/model"
)

func (s *Server) listInbox() ([]model.InboxItem, error) {
	rows, err := s.DB.Query(`SELECT id, type, title, url, meta, COALESCE(NULLIF(updated_at, ''), created_at), created_at FROM inbox_items ORDER BY created_at DESC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := []model.InboxItem{}
	for rows.Next() {
		var it model.InboxItem
		if err := rows.Scan(&it.ID, &it.Type, &it.Title, &it.URL, &it.Meta, &it.UpdatedAt, &it.CreatedAt); err != nil {
			return nil, err
		}
		items = append(items, it)
	}
	return items, rows.Err()
}

func (s *Server) handleListInbox(w http.ResponseWriter, r *http.Request) {
	items, err := s.listInbox()
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, items)
}

func (s *Server) handleCreateInbox(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Title string `json:"title"`
		URL   string `json:"url"`
		Type  string `json:"type"`
	}
	if err := decodeJSON(r, &body); err != nil {
		writeError(w, http.StatusBadRequest, "JSON inválido")
		return
	}
	body.Title = strings.TrimSpace(body.Title)
	if body.Title == "" {
		writeError(w, http.StatusBadRequest, "Conteúdo obrigatório")
		return
	}
	if body.URL == "" && (strings.HasPrefix(body.Title, "http://") || strings.HasPrefix(body.Title, "https://")) {
		body.URL = body.Title
	}
	if body.Type == "" {
		low := strings.ToLower(body.Title)
		if body.URL != "" {
			body.Type = "LINK"
		} else if strings.HasSuffix(low, ".pdf") {
			body.Type = "PDF"
		} else {
			body.Type = "NOTA"
		}
	}

	meta := "Capturado agora"
	if body.URL != "" {
		if parsed, err := url.Parse(body.URL); err == nil && parsed.Host != "" {
			meta = parsed.Host
		}
	}

	id := "in-" + uuid.NewString()[:8]
	now := time.Now().UTC().Format(time.RFC3339Nano)

	if _, err := s.DB.Exec(
		`INSERT INTO inbox_items (id, type, title, url, meta, updated_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
		id, body.Type, body.Title, body.URL, meta, now, now,
	); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	writeJSON(w, http.StatusCreated, model.InboxItem{
		ID:        id,
		Type:      body.Type,
		Title:     body.Title,
		URL:       body.URL,
		Meta:      meta,
		UpdatedAt: now,
		CreatedAt: now,
	})
}

func (s *Server) handleTriageInbox(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	var body struct {
		TopicID string `json:"topicId"`
	}
	if err := decodeJSON(r, &body); err != nil || body.TopicID == "" {
		writeError(w, http.StatusBadRequest, "topicId é obrigatório")
		return
	}

	var it model.InboxItem
	err := s.DB.QueryRow(`SELECT id, type, title, url, meta, created_at FROM inbox_items WHERE id = ?`, id).
		Scan(&it.ID, &it.Type, &it.Title, &it.URL, &it.Meta, &it.CreatedAt)
	if err != nil {
		writeError(w, http.StatusNotFound, "Item não encontrado")
		return
	}

	resID := "res-" + uuid.NewString()[:8]
	now := time.Now().UTC().Format(time.RFC3339Nano)

	tx, err := s.DB.Begin()
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	defer tx.Rollback()

	if _, err := tx.Exec(
		`INSERT INTO resources (id, topic_id, type, title, url, file_path, meta, size_bytes, updated_at, created_at) VALUES (?, ?, ?, ?, ?, '', ?, 0, ?, ?)`,
		resID, body.TopicID, it.Type, it.Title, it.URL, "Movido do Inbox", now, now,
	); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	if _, err := tx.Exec(`DELETE FROM inbox_items WHERE id = ?`, id); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	if _, err := tx.Exec(`INSERT OR REPLACE INTO tombstones (entity, id, deleted_at) VALUES ('inbox_items', ?, ?)`, id, now); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	if err := tx.Commit(); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	writeJSON(w, http.StatusOK, map[string]string{"resourceId": resID, "topicId": body.TopicID})
}

func (s *Server) handleDeleteInbox(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if _, err := s.DB.Exec(`DELETE FROM inbox_items WHERE id = ?`, id); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	s.recordTombstone("inbox_items", id)
	w.WriteHeader(http.StatusNoContent)
}
