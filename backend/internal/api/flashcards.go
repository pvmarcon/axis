package api

import (
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/pvmarcon/axis/backend/internal/model"
	"github.com/pvmarcon/axis/backend/internal/srs"
)

func (s *Server) listFlashcards() ([]model.Flashcard, error) {
	rows, err := s.DB.Query(`
		SELECT id, subject_id, topic_id, front, back, interval_days, ease_factor, reps, lapses, next_review_at, COALESCE(NULLIF(updated_at, ''), created_at), created_at
		FROM flashcards
		ORDER BY next_review_at ASC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	now := time.Now().UTC()
	cards := []model.Flashcard{}
	for rows.Next() {
		var c model.Flashcard
		if err := rows.Scan(&c.ID, &c.SubjectID, &c.TopicID, &c.Front, &c.Back, &c.IntervalDays, &c.EaseFactor, &c.Reps, &c.Lapses, &c.NextReviewAt, &c.UpdatedAt, &c.CreatedAt); err != nil {
			return nil, err
		}
		if t, err := parseFlexibleTime(c.NextReviewAt); err == nil {
			c.Due = !t.After(now)
		}
		cards = append(cards, c)
	}
	return cards, rows.Err()
}

func (s *Server) handleListFlashcards(w http.ResponseWriter, r *http.Request) {
	cards, err := s.listFlashcards()
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, cards)
}

func (s *Server) handleCreateFlashcard(w http.ResponseWriter, r *http.Request) {
	var body struct {
		SubjectID string `json:"subjectId"`
		TopicID   string `json:"topicId"`
		Front     string `json:"front"`
		Back      string `json:"back"`
	}
	if err := decodeJSON(r, &body); err != nil {
		writeError(w, http.StatusBadRequest, "JSON inválido")
		return
	}
	body.Front = strings.TrimSpace(body.Front)
	body.Back = strings.TrimSpace(body.Back)
	if body.Front == "" || body.Back == "" || body.TopicID == "" {
		writeError(w, http.StatusBadRequest, "topicId, front e back são obrigatórios")
		return
	}
	if body.SubjectID == "" {
		_ = s.DB.QueryRow(`SELECT subject_id FROM topics WHERE id = ?`, body.TopicID).Scan(&body.SubjectID)
	}

	id := "fc-" + uuid.NewString()[:8]
	now := time.Now().UTC()
	nowISO := now.Format(time.RFC3339Nano)

	if _, err := s.DB.Exec(`
		INSERT INTO flashcards (id, subject_id, topic_id, front, back, interval_days, ease_factor, reps, lapses, next_review_at, updated_at, created_at)
		VALUES (?, ?, ?, ?, ?, 0, 2.5, 0, 0, ?, ?, ?)
	`, id, body.SubjectID, body.TopicID, body.Front, body.Back, nowISO, nowISO, nowISO); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	writeJSON(w, http.StatusCreated, model.Flashcard{
		ID:           id,
		SubjectID:    body.SubjectID,
		TopicID:      body.TopicID,
		Front:        body.Front,
		Back:         body.Back,
		EaseFactor:   2.5,
		NextReviewAt: nowISO,
		Due:          true,
		UpdatedAt:    nowISO,
		CreatedAt:    nowISO,
	})
}

func (s *Server) handleReviewFlashcard(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	var body struct {
		Rating int `json:"rating"` // 1..4
	}
	if err := decodeJSON(r, &body); err != nil || body.Rating < 1 || body.Rating > 4 {
		writeError(w, http.StatusBadRequest, "rating deve estar entre 1 e 4")
		return
	}

	var prevInterval, prevEase float64
	var reps, lapses int
	var topicID string
	err := s.DB.QueryRow(
		`SELECT topic_id, interval_days, ease_factor, reps, lapses FROM flashcards WHERE id = ?`, id,
	).Scan(&topicID, &prevInterval, &prevEase, &reps, &lapses)
	if err != nil {
		writeError(w, http.StatusNotFound, "Flashcard não encontrado")
		return
	}

	now := time.Now().UTC()
	nowISO := now.Format(time.RFC3339Nano)
	res := srs.Schedule(body.Rating, prevInterval, prevEase, reps, lapses, now)
	nextISO := res.NextReviewAt.Format(time.RFC3339Nano)

	if _, err := s.DB.Exec(`
		UPDATE flashcards SET interval_days = ?, ease_factor = ?, reps = ?, lapses = ?, next_review_at = ?, updated_at = ?
		WHERE id = ?
	`, res.IntervalDays, res.EaseFactor, res.Reps, res.Lapses, nextISO, nowISO, id); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	_, _ = s.DB.Exec(`UPDATE topics SET next_review = ?, updated_at = ? WHERE id = ?`, "Em "+res.HumanLabel, nowISO, topicID)

	writeJSON(w, http.StatusOK, map[string]any{
		"id":           id,
		"nextReviewAt": nextISO,
		"humanLabel":   res.HumanLabel,
		"intervalDays": res.IntervalDays,
	})
}

func (s *Server) handleDeleteFlashcard(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if _, err := s.DB.Exec(`DELETE FROM flashcards WHERE id = ?`, id); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	s.recordTombstone("flashcards", id)
	w.WriteHeader(http.StatusNoContent)
}
