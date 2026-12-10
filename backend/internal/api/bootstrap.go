package api

import (
	"fmt"
	"net/http"
	"strconv"
	"strings"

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
	return res
}

func (s *Server) handleHealth(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok", "engine": "go-sqlite"})
}

func (s *Server) handleBootstrap(w http.ResponseWriter, r *http.Request) {
	subjects, err := s.listSubjects()
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	topics, err := s.listTopics("")
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	cards, err := s.listFlashcards()
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	inbox, err := s.listInbox()
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	deadlines, err := s.listDeadlines()
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	stats, err := s.computeStats()
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	writeJSON(w, http.StatusOK, model.BootstrapResponse{
		Settings:   s.loadSettings(),
		Subjects:   subjects,
		Topics:     topics,
		Flashcards: cards,
		Inbox:      inbox,
		Deadlines:  deadlines,
		Stats:      stats,
	})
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
	writeJSON(w, http.StatusOK, s.loadSettings())
}

func (s *Server) handleResetWorkspace(w http.ResponseWriter, r *http.Request) {
	tx, err := s.DB.Begin()
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	defer tx.Rollback()

	tables := []string{"study_sessions", "flashcards", "resources", "topics", "deadlines", "inbox_items", "subjects", "settings"}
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
