package api

import (
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/pvmarcon/axis/backend/internal/model"
)

func (s *Server) handleCreateResource(w http.ResponseWriter, r *http.Request) {
	topicID := r.PathValue("topicId")
	var body struct {
		Type  string `json:"type"`
		Title string `json:"title"`
		URL   string `json:"url"`
		Meta  string `json:"meta"`
	}
	if err := decodeJSON(r, &body); err != nil {
		writeError(w, http.StatusBadRequest, "JSON inválido")
		return
	}
	body.Title = strings.TrimSpace(body.Title)
	body.URL = strings.TrimSpace(body.URL)
	if body.Title == "" && body.URL == "" {
		writeError(w, http.StatusBadRequest, "Título ou URL é obrigatório")
		return
	}
	if body.Title == "" {
		body.Title = body.URL
	}
	if body.Type == "" {
		if strings.Contains(body.URL, "youtube.com") || strings.Contains(body.URL, "youtu.be") {
			body.Type = "VÍDEO"
		} else if body.URL != "" {
			body.Type = "LINK"
		} else {
			body.Type = "NOTA"
		}
	}
	if body.Meta == "" && body.URL != "" {
		if parsed, err := url.Parse(body.URL); err == nil && parsed.Host != "" {
			body.Meta = parsed.Host
		}
	}

	id := "res-" + uuid.NewString()[:8]
	now := time.Now().UTC().Format(time.RFC3339)

	if _, err := s.DB.Exec(
		`INSERT INTO resources (id, topic_id, type, title, url, file_path, meta, size_bytes, created_at) VALUES (?, ?, ?, ?, ?, '', ?, 0, ?)`,
		id, topicID, body.Type, body.Title, body.URL, body.Meta, now,
	); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	writeJSON(w, http.StatusCreated, model.Resource{
		ID:        id,
		TopicID:   topicID,
		Type:      body.Type,
		Title:     body.Title,
		URL:       body.URL,
		Meta:      body.Meta,
		CreatedAt: now,
	})
}

func (s *Server) handleUploadPDF(w http.ResponseWriter, r *http.Request) {
	topicID := r.PathValue("topicId")
	// Limit upload to 50MB
	r.Body = http.MaxBytesReader(w, r.Body, 50<<20)
	if err := r.ParseMultipartForm(10 << 20); err != nil {
		writeError(w, http.StatusBadRequest, "Arquivo muito grande ou multipart inválido (máx 50MB)")
		return
	}

	file, header, err := r.FormFile("file")
	if err != nil {
		writeError(w, http.StatusBadRequest, "Campo 'file' não encontrado")
		return
	}
	defer file.Close()

	id := "res-" + uuid.NewString()[:8]
	ext := strings.ToLower(filepath.Ext(header.Filename))
	if ext == "" {
		ext = ".pdf"
	}
	storedName := id + ext
	destPath := filepath.Join(s.Cfg.UploadsDir, storedName)

	dst, err := os.Create(destPath)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Falha ao salvar arquivo no volume")
		return
	}
	defer dst.Close()

	written, err := io.Copy(dst, file)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Falha ao gravar arquivo")
		return
	}

	meta := formatBytes(written)
	now := time.Now().UTC().Format(time.RFC3339)
	fileURL := "/api/files/" + id
	resType := "PDF"
	if ext != ".pdf" {
		resType = strings.TrimPrefix(strings.ToUpper(ext), ".")
	}

	if _, err := s.DB.Exec(
		`INSERT INTO resources (id, topic_id, type, title, url, file_path, meta, size_bytes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		id, topicID, resType, header.Filename, fileURL, storedName, "Arquivo local · "+meta, written, now,
	); err != nil {
		_ = os.Remove(destPath)
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	writeJSON(w, http.StatusCreated, model.Resource{
		ID:        id,
		TopicID:   topicID,
		Type:      resType,
		Title:     header.Filename,
		URL:       fileURL,
		FilePath:  storedName,
		Meta:      "Arquivo local · " + meta,
		SizeBytes: written,
		CreatedAt: now,
	})
}

func (s *Server) handleServeFile(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	var filePath, title string
	err := s.DB.QueryRow(`SELECT file_path, title FROM resources WHERE id = ?`, id).Scan(&filePath, &title)
	if err != nil || filePath == "" {
		writeError(w, http.StatusNotFound, "Arquivo não encontrado")
		return
	}

	fullPath := filepath.Join(s.Cfg.UploadsDir, filepath.Base(filePath))
	if _, err := os.Stat(fullPath); err != nil {
		writeError(w, http.StatusNotFound, "Arquivo ausente no disco")
		return
	}

	w.Header().Set("Content-Disposition", fmt.Sprintf(`inline; filename="%s"`, filepath.Base(title)))
	http.ServeFile(w, r, fullPath)
}

func (s *Server) handleDeleteResource(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	var filePath string
	_ = s.DB.QueryRow(`SELECT file_path FROM resources WHERE id = ?`, id).Scan(&filePath)
	if filePath != "" {
		_ = os.Remove(filepath.Join(s.Cfg.UploadsDir, filepath.Base(filePath)))
	}
	if _, err := s.DB.Exec(`DELETE FROM resources WHERE id = ?`, id); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	s.recordTombstone("resources", id)
	w.WriteHeader(http.StatusNoContent)
}

func formatBytes(b int64) string {
	if b >= 1<<20 {
		return fmt.Sprintf("%.1f MB", float64(b)/(1<<20))
	}
	return fmt.Sprintf("%.1f KB", float64(b)/1024.0)
}
