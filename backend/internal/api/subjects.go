package api

import (
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/pvmarcon/axis/backend/internal/model"
)

func (s *Server) listSubjects() ([]model.Subject, error) {
	weekAgo := time.Now().UTC().AddDate(0, 0, -7).Format(time.RFC3339)

	rows, err := s.DB.Query(`
		SELECT
			sub.id, sub.name, sub.category, sub.weekly_goal_h, sub.modules_json, COALESCE(NULLIF(sub.updated_at, ''), sub.created_at), sub.created_at,
			COALESCE((SELECT SUM(duration_min) FROM study_sessions ss WHERE ss.subject_id = sub.id AND ss.started_at >= ?), 0) AS week_mins,
			(SELECT COUNT(*) FROM topics t WHERE t.subject_id = sub.id) AS topic_count,
			(SELECT COUNT(*) FROM topics t WHERE t.subject_id = sub.id AND t.status = 'Dominado') AS done_count
		FROM subjects sub
		ORDER BY sub.created_at ASC
	`, weekAgo)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	subjects := []model.Subject{}
	for rows.Next() {
		var sub model.Subject
		var modulesRaw string
		var weekMins int
		if err := rows.Scan(&sub.ID, &sub.Name, &sub.Category, &sub.WeeklyGoalH, &modulesRaw, &sub.UpdatedAt, &sub.CreatedAt, &weekMins, &sub.TopicCount, &sub.DoneCount); err != nil {
			return nil, err
		}
		_ = json.Unmarshal([]byte(modulesRaw), &sub.Modules)
		if sub.Modules == nil {
			sub.Modules = []string{}
		}
		sub.StudiedWeekH = float64(int((float64(weekMins)/60.0)*10+0.5)) / 10.0
		subjects = append(subjects, sub)
	}
	return subjects, rows.Err()
}

func (s *Server) handleListSubjects(w http.ResponseWriter, r *http.Request) {
	subjects, err := s.listSubjects()
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, subjects)
}

func (s *Server) handleCreateSubject(w http.ResponseWriter, r *http.Request) {
	var body struct {
		ID          string   `json:"id"`
		Name        string   `json:"name"`
		Category    string   `json:"category"`
		WeeklyGoalH float64  `json:"weeklyGoalH"`
		Modules     []string `json:"modules"`
	}
	if err := decodeJSON(r, &body); err != nil {
		writeError(w, http.StatusBadRequest, "JSON inválido")
		return
	}
	body.Name = strings.TrimSpace(body.Name)
	if body.Name == "" {
		writeError(w, http.StatusBadRequest, "Nome da matéria é obrigatório")
		return
	}
	if body.Category == "" {
		body.Category = "Faculdade"
	}
	if body.WeeklyGoalH <= 0 {
		body.WeeklyGoalH = 4
	}
	if len(body.Modules) == 0 {
		body.Modules = []string{"Notas", "PDFs"}
	}

	modBytes, _ := json.Marshal(body.Modules)
	id := strings.TrimSpace(body.ID)
	if id == "" {
		id = "sub-" + uuid.NewString()[:8]
	}
	now := time.Now().UTC().Format(time.RFC3339Nano)

	if _, err := s.DB.Exec(
		`INSERT INTO subjects (id, name, category, weekly_goal_h, modules_json, updated_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
		id, body.Name, body.Category, body.WeeklyGoalH, string(modBytes), now, now,
	); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	writeJSON(w, http.StatusCreated, model.Subject{
		ID:          id,
		Name:        body.Name,
		Category:    body.Category,
		WeeklyGoalH: body.WeeklyGoalH,
		Modules:     body.Modules,
		UpdatedAt:   now,
		CreatedAt:   now,
	})
}

func (s *Server) handleUpdateSubject(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	var body struct {
		Name        *string   `json:"name"`
		Category    *string   `json:"category"`
		WeeklyGoalH *float64  `json:"weeklyGoalH"`
		Modules     *[]string `json:"modules"`
	}
	if err := decodeJSON(r, &body); err != nil {
		writeError(w, http.StatusBadRequest, "JSON inválido")
		return
	}
	now := time.Now().UTC().Format(time.RFC3339Nano)

	if body.Name != nil && strings.TrimSpace(*body.Name) != "" {
		_, _ = s.DB.Exec(`UPDATE subjects SET name = ?, updated_at = ? WHERE id = ?`, strings.TrimSpace(*body.Name), now, id)
	}
	if body.Category != nil {
		_, _ = s.DB.Exec(`UPDATE subjects SET category = ?, updated_at = ? WHERE id = ?`, *body.Category, now, id)
	}
	if body.WeeklyGoalH != nil && *body.WeeklyGoalH > 0 {
		_, _ = s.DB.Exec(`UPDATE subjects SET weekly_goal_h = ?, updated_at = ? WHERE id = ?`, *body.WeeklyGoalH, now, id)
	}
	if body.Modules != nil {
		b, _ := json.Marshal(*body.Modules)
		_, _ = s.DB.Exec(`UPDATE subjects SET modules_json = ?, updated_at = ? WHERE id = ?`, string(b), now, id)
	}

	subjects, err := s.listSubjects()
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	for _, sub := range subjects {
		if sub.ID == id {
			writeJSON(w, http.StatusOK, sub)
			return
		}
	}
	writeError(w, http.StatusNotFound, "Matéria não encontrada")
}

func (s *Server) handleDeleteSubject(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if _, err := s.DB.Exec(`DELETE FROM subjects WHERE id = ?`, id); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	s.recordTombstone("subjects", id)
	w.WriteHeader(http.StatusNoContent)
}
