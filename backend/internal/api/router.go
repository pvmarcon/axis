package api

import (
	"database/sql"
	"encoding/json"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"github.com/pvmarcon/axis/backend/internal/config"
)

type Server struct {
	DB  *sql.DB
	Cfg config.Config
}

func NewServer(db *sql.DB, cfg config.Config) *Server {
	return &Server{DB: db, Cfg: cfg}
}

func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()

	// Health, Bootstrap & Bidirectional Sync
	mux.HandleFunc("GET /api/health", s.handleHealth)
	mux.HandleFunc("GET /api/bootstrap", s.handleBootstrap)
	mux.HandleFunc("POST /api/sync", s.handleSync)
	mux.HandleFunc("PATCH /api/settings", s.handleUpdateSettings)
	mux.HandleFunc("POST /api/reset", s.handleResetWorkspace)

	// Subjects
	mux.HandleFunc("GET /api/subjects", s.handleListSubjects)
	mux.HandleFunc("POST /api/subjects", s.handleCreateSubject)
	mux.HandleFunc("PATCH /api/subjects/{id}", s.handleUpdateSubject)
	mux.HandleFunc("DELETE /api/subjects/{id}", s.handleDeleteSubject)

	// Topics
	mux.HandleFunc("GET /api/topics", s.handleListTopics)
	mux.HandleFunc("POST /api/topics", s.handleCreateTopic)
	mux.HandleFunc("PATCH /api/topics/{id}", s.handleUpdateTopic)
	mux.HandleFunc("DELETE /api/topics/{id}", s.handleDeleteTopic)

	// Resources & PDF uploads/streaming
	mux.HandleFunc("POST /api/topics/{topicId}/resources", s.handleCreateResource)
	mux.HandleFunc("POST /api/topics/{topicId}/upload", s.handleUploadPDF)
	mux.HandleFunc("DELETE /api/resources/{id}", s.handleDeleteResource)
	mux.HandleFunc("GET /api/files/{id}", s.handleServeFile)

	// Flashcards & SRS Reviews
	mux.HandleFunc("GET /api/flashcards", s.handleListFlashcards)
	mux.HandleFunc("POST /api/flashcards", s.handleCreateFlashcard)
	mux.HandleFunc("POST /api/flashcards/{id}/review", s.handleReviewFlashcard)
	mux.HandleFunc("DELETE /api/flashcards/{id}", s.handleDeleteFlashcard)

	// Inbox
	mux.HandleFunc("GET /api/inbox", s.handleListInbox)
	mux.HandleFunc("POST /api/inbox", s.handleCreateInbox)
	mux.HandleFunc("POST /api/inbox/{id}/triage", s.handleTriageInbox)
	mux.HandleFunc("DELETE /api/inbox/{id}", s.handleDeleteInbox)

	// Deadlines
	mux.HandleFunc("GET /api/deadlines", s.handleListDeadlines)
	mux.HandleFunc("POST /api/deadlines", s.handleCreateDeadline)
	mux.HandleFunc("PATCH /api/deadlines/{id}", s.handleUpdateDeadline)
	mux.HandleFunc("DELETE /api/deadlines/{id}", s.handleDeleteDeadline)

	// Focus Sessions & Stats
	mux.HandleFunc("POST /api/sessions", s.handleCreateSession)
	mux.HandleFunc("GET /api/stats", s.handleGetStats)

	// Static SPA frontend (when STATIC_DIR is configured, e.g. in Docker)
	if s.Cfg.StaticDir != "" {
		mux.Handle("/", spaHandler(s.Cfg.StaticDir))
	}

	return corsMiddleware(loggingMiddleware(mux))
}

func spaHandler(staticDir string) http.Handler {
	fs := http.FileServer(http.Dir(staticDir))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/api/") {
			http.NotFound(w, r)
			return
		}
		clean := filepath.Clean(r.URL.Path)
		full := filepath.Join(staticDir, clean)
		if info, err := os.Stat(full); err == nil && !info.IsDir() {
			fs.ServeHTTP(w, r)
			return
		}
		http.ServeFile(w, r, filepath.Join(staticDir, "index.html"))
	})
}

func writeJSON(w http.ResponseWriter, status int, data any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(data)
}

func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}

func decodeJSON(r *http.Request, dst any) error {
	defer r.Body.Close()
	dec := json.NewDecoder(http.MaxBytesReader(nil, r.Body, 4<<20))
	return dec.Decode(dst)
}

func corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PATCH, PUT, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func loggingMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/api/") {
			log.Printf("%s %s", r.Method, r.URL.Path)
		}
		next.ServeHTTP(w, r)
	})
}
