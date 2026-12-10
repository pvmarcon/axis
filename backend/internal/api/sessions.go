package api

import (
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"time"

	"github.com/google/uuid"
	"github.com/pvmarcon/axis/backend/internal/model"
)

func (s *Server) handleCreateSession(w http.ResponseWriter, r *http.Request) {
	var body struct {
		TopicID     string `json:"topicId"`
		SubjectID   string `json:"subjectId"`
		DurationMin int    `json:"durationMin"`
		Mode        string `json:"mode"`
	}
	if err := decodeJSON(r, &body); err != nil {
		writeError(w, http.StatusBadRequest, "JSON inválido")
		return
	}
	if body.DurationMin <= 0 {
		body.DurationMin = 1
	}
	if body.Mode == "" {
		body.Mode = "Foco"
	}
	if body.SubjectID == "" && body.TopicID != "" {
		_ = s.DB.QueryRow(`SELECT subject_id FROM topics WHERE id = ?`, body.TopicID).Scan(&body.SubjectID)
	}

	id := "ses-" + uuid.NewString()[:8]
	now := time.Now().UTC().Format(time.RFC3339Nano)

	if _, err := s.DB.Exec(
		`INSERT INTO study_sessions (id, topic_id, subject_id, duration_min, mode, started_at, updated_at) VALUES (?, NULLIF(?, ''), NULLIF(?, ''), ?, ?, ?, ?)`,
		id, body.TopicID, body.SubjectID, body.DurationMin, body.Mode, now, now,
	); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	stats, err := s.computeStats()
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusCreated, stats)
}

func (s *Server) handleGetStats(w http.ResponseWriter, r *http.Request) {
	stats, err := s.computeStats()
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, stats)
}

func (s *Server) computeStats() (model.StatsResponse, error) {
	settings := s.loadSettings()
	now := time.Now().UTC()
	todayKey := now.Format("2006-01-02")

	type rawSess struct {
		id          string
		topicID     string
		topicTitle  string
		subjectID   string
		subjectName string
		mins        int
		mode        string
		startedAt   time.Time
		dayKey      string
	}

	rows, err := s.DB.Query(`
		SELECT
			ss.id,
			COALESCE(ss.topic_id, ''),
			COALESCE(t.title, 'Foco livre'),
			COALESCE(ss.subject_id, ''),
			COALESCE(sub.name, 'Geral'),
			ss.duration_min,
			ss.mode,
			ss.started_at
		FROM study_sessions ss
		LEFT JOIN topics t ON t.id = ss.topic_id
		LEFT JOIN subjects sub ON sub.id = ss.subject_id
		ORDER BY ss.started_at DESC
	`)
	if err != nil {
		return model.StatsResponse{}, err
	}
	defer rows.Close()

	minsByDay := map[string]int{}
	topSubByDay := map[string]map[string]int{}
	recent := []model.StudySession{}

	weekStart := now.AddDate(0, 0, -6).Format("2006-01-02")
	prevWeekStart := now.AddDate(0, 0, -13).Format("2006-01-02")
	studiedToday := 0
	studiedWeek := 0
	studiedPrevWeek := 0

	for rows.Next() {
		var rs rawSess
		var tsStr string
		if err := rows.Scan(&rs.id, &rs.topicID, &rs.topicTitle, &rs.subjectID, &rs.subjectName, &rs.mins, &rs.mode, &tsStr); err != nil {
			return model.StatsResponse{}, err
		}
		t, err := time.Parse(time.RFC3339, tsStr)
		if err != nil {
			t = now
		}
		rs.startedAt = t
		rs.dayKey = t.Format("2006-01-02")

		minsByDay[rs.dayKey] += rs.mins
		if topSubByDay[rs.dayKey] == nil {
			topSubByDay[rs.dayKey] = map[string]int{}
		}
		topSubByDay[rs.dayKey][rs.subjectName] += rs.mins

		if rs.dayKey == todayKey {
			studiedToday += rs.mins
		}
		if rs.dayKey >= weekStart {
			studiedWeek += rs.mins
		} else if rs.dayKey >= prevWeekStart {
			studiedPrevWeek += rs.mins
		}

		if len(recent) < 8 {
			recent = append(recent, model.StudySession{
				ID:          rs.id,
				TopicID:     rs.topicID,
				TopicTitle:  rs.topicTitle,
				SubjectID:   rs.subjectID,
				SubjectName: rs.subjectName,
				DurationMin: rs.mins,
				Mode:        rs.mode,
				StartedAt:   tsStr,
			})
		}
	}

	weekDelta := 0
	if studiedPrevWeek > 0 {
		weekDelta = int(((float64(studiedWeek-studiedPrevWeek) / float64(studiedPrevWeek)) * 100.0))
	} else if studiedWeek > 0 {
		weekDelta = 100
	}

	// Calculate current & best streak
	streak := 0
	for i := 0; i < 365; i++ {
		k := now.AddDate(0, 0, -i).Format("2006-01-02")
		if minsByDay[k] > 0 {
			streak++
		} else if i == 0 {
			continue // allow today to still be in progress
		} else {
			break
		}
	}
	bestStreak := streak
	run := 0
	for i := 111; i >= 0; i-- {
		k := now.AddDate(0, 0, -i).Format("2006-01-02")
		if minsByDay[k] > 0 {
			run++
			if run > bestStreak {
				bestStreak = run
			}
		} else {
			run = 0
		}
	}

	// Build 14-day chart
	chart14d := make([]model.ChartPoint, 0, 14)
	for i := 13; i >= 0; i-- {
		d := now.AddDate(0, 0, -i)
		k := d.Format("2006-01-02")
		mins := minsByDay[k]
		mainSub := "Descanso"
		bestSubMin := 0
		for subName, sm := range topSubByDay[k] {
			if sm > bestSubMin {
				bestSubMin = sm
				mainSub = subName
			}
		}
		chart14d = append(chart14d, model.ChartPoint{
			Day:     d.Format("02/01"),
			Short:   d.Format("02"),
			Mins:    mins,
			Subject: mainSub,
		})
	}

	// Build 4-week chart
	chart4w := make([]model.ChartPoint, 0, 4)
	for w := 3; w >= 0; w-- {
		totalW := 0
		for d := 0; d < 7; d++ {
			k := now.AddDate(0, 0, -(w*7 + d)).Format("2006-01-02")
			totalW += minsByDay[k]
		}
		avg := totalW / 7
		avgLabel := fmt.Sprintf("Média %dh %02dm/dia", avg/60, avg%60)
		if avg < 60 {
			avgLabel = fmt.Sprintf("Média %d min/dia", avg)
		}
		idx := 4 - w
		chart4w = append(chart4w, model.ChartPoint{
			Day:     fmt.Sprintf("Semana %d", idx),
			Short:   fmt.Sprintf("S%d", idx),
			Mins:    totalW,
			Subject: avgLabel,
		})
	}

	// Build 16-week heatmap (112 days)
	heatmap := make([]model.HeatmapCell, 0, 112)
	for i := 111; i >= 0; i-- {
		d := now.AddDate(0, 0, -i)
		k := d.Format("2006-01-02")
		mins := minsByDay[k]
		lvl := 0
		switch {
		case mins >= 120:
			lvl = 4
		case mins >= 80:
			lvl = 3
		case mins >= 45:
			lvl = 2
		case mins > 0:
			lvl = 1
		}
		heatmap = append(heatmap, model.HeatmapCell{
			Date:  k,
			Label: d.Format("02/01"),
			Mins:  mins,
			Level: lvl,
		})
	}

	// Subject distribution
	subjects, _ := s.listSubjects()
	dist := make([]model.SubjectDistribution, 0, len(subjects))
	for _, sub := range subjects {
		dist = append(dist, model.SubjectDistribution{
			SubjectID:    sub.ID,
			Name:         sub.Name,
			StudiedWeekH: sub.StudiedWeekH,
			WeeklyGoalH:  sub.WeeklyGoalH,
		})
	}

	// Retention estimate from flashcards
	var totalReps, totalLapses int
	_ = s.DB.QueryRow(`SELECT COALESCE(SUM(reps),0), COALESCE(SUM(lapses),0) FROM flashcards`).Scan(&totalReps, &totalLapses)
	retention := 0
	if totalReps+totalLapses > 0 {
		retention = int((float64(totalReps) / float64(totalReps+totalLapses)) * 100.0)
	}

	// Disk usage inside DATA_DIR
	var storageBytes int64
	_ = filepath.Walk(s.Cfg.DataDir, func(_ string, info os.FileInfo, err error) error {
		if err == nil && !info.IsDir() {
			storageBytes += info.Size()
		}
		return nil
	})
	var pdfCount int
	_ = s.DB.QueryRow(`SELECT COUNT(*) FROM resources WHERE file_path != ''`).Scan(&pdfCount)

	return model.StatsResponse{
		StudiedTodayMin: studiedToday,
		DailyGoalMin:    settings.DailyGoalMin,
		StudiedWeekMin:  studiedWeek,
		WeekDeltaPct:    weekDelta,
		StreakDays:      streak,
		BestStreakDays:  bestStreak,
		RetentionPct:    retention,
		StorageBytes:    storageBytes,
		PDFCount:        pdfCount,
		Chart14d:        chart14d,
		Chart4w:         chart4w,
		Heatmap:         heatmap,
		Distribution:    dist,
		RecentSessions:  recent,
	}, nil
}
