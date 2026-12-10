package api

import (
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/pvmarcon/axis/backend/internal/model"
)

func (s *Server) loadSettings() model.Settings {
	res := model.Settings{
		UserName:     s.Cfg.UserName,
		DailyGoalMin: s.Cfg.DailyGoalMin,
		Onboarded:    false,
	}
	var name string
	if err := s.DB.QueryRow(`SELECT value FROM settings WHERE key = 'user_name'`).Scan(&name); err == nil && name != "" {
		res.UserName = name
	}
	var goalStr string
	if err := s.DB.QueryRow(`SELECT value FROM settings WHERE key = 'daily_goal_min'`).Scan(&goalStr); err == nil {
		if n, err := strconv.Atoi(goalStr); err == nil && n > 0 {
			res.DailyGoalMin = n
		}
	}
	var ob string
	if err := s.DB.QueryRow(`SELECT value FROM settings WHERE key = 'onboarded'`).Scan(&ob); err == nil {
		res.Onboarded = ob == "true"
	} else if res.UserName != "" {
		res.Onboarded = true
	}
	var upd string
	if err := s.DB.QueryRow(`SELECT value FROM settings WHERE key = 'settings_updated_at'`).Scan(&upd); err == nil {
		res.UpdatedAt = upd
	}
	return res
}

func (s *Server) handleHealth(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (s *Server) buildBootstrap() (model.BootstrapResponse, error) {
	subjects, err := s.listSubjects()
	if err != nil {
		return model.BootstrapResponse{}, err
	}
	topics, err := s.listTopics("")
	if err != nil {
		return model.BootstrapResponse{}, err
	}
	cards, err := s.listFlashcards()
	if err != nil {
		return model.BootstrapResponse{}, err
	}
	inbox, err := s.listInbox()
	if err != nil {
		return model.BootstrapResponse{}, err
	}
	deadlines, err := s.listDeadlines()
	if err != nil {
		return model.BootstrapResponse{}, err
	}
	sessions, err := s.listAllSessions()
	if err != nil {
		return model.BootstrapResponse{}, err
	}
	tombstones, err := s.listTombstones()
	if err != nil {
		return model.BootstrapResponse{}, err
	}
	stats, err := s.computeStats()
	if err != nil {
		return model.BootstrapResponse{}, err
	}

	return model.BootstrapResponse{
		Settings:   s.loadSettings(),
		Subjects:   subjects,
		Topics:     topics,
		Flashcards: cards,
		Inbox:      inbox,
		Deadlines:  deadlines,
		Sessions:   sessions,
		Tombstones: tombstones,
		Stats:      stats,
		ServerTime: time.Now().UTC().Format(time.RFC3339Nano),
	}, nil
}

func (s *Server) handleBootstrap(w http.ResponseWriter, r *http.Request) {
	boot, err := s.buildBootstrap()
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, boot)
}

func (s *Server) handleUpdateSettings(w http.ResponseWriter, r *http.Request) {
	var body struct {
		UserName     *string `json:"userName"`
		DailyGoalMin *int    `json:"dailyGoalMin"`
		Onboarded    *bool   `json:"onboarded"`
	}
	if err := decodeJSON(r, &body); err != nil {
		writeError(w, http.StatusBadRequest, "JSON inválido")
		return
	}
	now := time.Now().UTC().Format(time.RFC3339Nano)
	if body.UserName != nil {
		_, _ = s.DB.Exec(`INSERT OR REPLACE INTO settings (key, value) VALUES ('user_name', ?)`, strings.TrimSpace(*body.UserName))
	}
	if body.DailyGoalMin != nil && *body.DailyGoalMin >= 15 {
		_, _ = s.DB.Exec(`INSERT OR REPLACE INTO settings (key, value) VALUES ('daily_goal_min', ?)`, fmt.Sprintf("%d", *body.DailyGoalMin))
	}
	if body.Onboarded != nil {
		val := "false"
		if *body.Onboarded {
			val = "true"
		}
		_, _ = s.DB.Exec(`INSERT OR REPLACE INTO settings (key, value) VALUES ('onboarded', ?)`, val)
	}
	_, _ = s.DB.Exec(`INSERT OR REPLACE INTO settings (key, value) VALUES ('settings_updated_at', ?)`, now)
	writeJSON(w, http.StatusOK, s.loadSettings())
}

func (s *Server) handleResetWorkspace(w http.ResponseWriter, r *http.Request) {
	tx, err := s.DB.Begin()
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	defer tx.Rollback()

	tables := []string{"study_sessions", "flashcards", "resources", "topics", "deadlines", "inbox_items", "subjects", "settings", "tombstones"}
	for _, tbl := range tables {
		if _, err := tx.Exec(`DELETE FROM ` + tbl); err != nil {
			writeError(w, http.StatusInternalServerError, err.Error())
			return
		}
	}
	if err := tx.Commit(); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
