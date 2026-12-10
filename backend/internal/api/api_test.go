package api

import (
	"bytes"
	"encoding/json"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"

	"github.com/pvmarcon/axis/backend/internal/config"
	"github.com/pvmarcon/axis/backend/internal/db"
	"github.com/pvmarcon/axis/backend/internal/model"
)

func setupTestServer(t *testing.T) http.Handler {
	t.Helper()
	dir := t.TempDir()
	cfg := config.Config{
		Port:         "8080",
		DataDir:      dir,
		DBPath:       filepath.Join(dir, "axis.db"),
		UploadsDir:   filepath.Join(dir, "uploads"),
		UserName:     "Pedro",
		DailyGoalMin: 120,
		SeedDemo:     true,
	}
	conn, err := db.Open(cfg.DBPath, cfg.UploadsDir)
	if err != nil {
		t.Fatalf("open db: %v", err)
	}
	t.Cleanup(func() { _ = conn.Close() })

	if err := db.SeedIfEmpty(conn, cfg.UploadsDir, cfg.UserName, cfg.DailyGoalMin); err != nil {
		t.Fatalf("seed db: %v", err)
	}

	return NewServer(conn, cfg).Handler()
}

func TestEndToEndAPI(t *testing.T) {
	h := setupTestServer(t)

	// 1. Bootstrap returns seeded subjects, topics, flashcards, stats
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/bootstrap", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("bootstrap expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	var boot model.BootstrapResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &boot); err != nil {
		t.Fatalf("decode bootstrap: %v", err)
	}
	if boot.Settings.UserName != "Pedro" || len(boot.Subjects) < 4 || len(boot.Stats.Chart14d) != 14 {
		t.Fatalf("unexpected bootstrap payload: user=%s subjects=%d chart14d=%d", boot.Settings.UserName, len(boot.Subjects), len(boot.Stats.Chart14d))
	}

	// 2. Serve seeded sample PDF
	pdfRec := httptest.NewRecorder()
	h.ServeHTTP(pdfRec, httptest.NewRequest(http.MethodGet, "/api/files/res-1", nil))
	if pdfRec.Code != http.StatusOK || !bytes.HasPrefix(pdfRec.Body.Bytes(), []byte("%PDF-")) {
		t.Fatalf("expected valid PDF from /api/files/res-1, got status=%d len=%d", pdfRec.Code, pdfRec.Body.Len())
	}

	// 3. Create subject + topic + upload PDF
	subBody := bytes.NewBufferString(`{"name":"Sistemas Operacionais","category":"Faculdade","weeklyGoalH":5}`)
	subRec := httptest.NewRecorder()
	h.ServeHTTP(subRec, httptest.NewRequest(http.MethodPost, "/api/subjects", subBody))
	if subRec.Code != http.StatusCreated {
		t.Fatalf("create subject expected 201, got %d", subRec.Code)
	}
	var sub model.Subject
	_ = json.Unmarshal(subRec.Body.Bytes(), &sub)

	topBody := bytes.NewBufferString(`{"subjectId":"` + sub.ID + `","title":"Escalonamento de Processos"}`)
	topRec := httptest.NewRecorder()
	h.ServeHTTP(topRec, httptest.NewRequest(http.MethodPost, "/api/topics", topBody))
	if topRec.Code != http.StatusCreated {
		t.Fatalf("create topic expected 201, got %d", topRec.Code)
	}
	var top model.Topic
	_ = json.Unmarshal(topRec.Body.Bytes(), &top)

	var mpBuf bytes.Buffer
	mw := multipart.NewWriter(&mpBuf)
	fw, _ := mw.CreateFormFile("file", "aula_so.pdf")
	_, _ = fw.Write([]byte("%PDF-1.4\n%test"))
	_ = mw.Close()

	upReq := httptest.NewRequest(http.MethodPost, "/api/topics/"+top.ID+"/upload", &mpBuf)
	upReq.Header.Set("Content-Type", mw.FormDataContentType())
	upRec := httptest.NewRecorder()
	h.ServeHTTP(upRec, upReq)
	if upRec.Code != http.StatusCreated {
		t.Fatalf("upload pdf expected 201, got %d: %s", upRec.Code, upRec.Body.String())
	}

	// 4. Review flashcard + log study session
	revRec := httptest.NewRecorder()
	h.ServeHTTP(revRec, httptest.NewRequest(http.MethodPost, "/api/flashcards/fc-1/review", bytes.NewBufferString(`{"rating":3}`)))
	if revRec.Code != http.StatusOK {
		t.Fatalf("review expected 200, got %d", revRec.Code)
	}

	sesRec := httptest.NewRecorder()
	h.ServeHTTP(sesRec, httptest.NewRequest(http.MethodPost, "/api/sessions", bytes.NewBufferString(`{"topicId":"`+top.ID+`","durationMin":25,"mode":"Pomodoro"}`)))
	if sesRec.Code != http.StatusCreated {
		t.Fatalf("log session expected 201, got %d", sesRec.Code)
	}
}

func TestCleanStartupAndSimplifiedOnboarding(t *testing.T) {
	dir := t.TempDir()
	cfg := config.Config{
		Port:         "4729",
		DataDir:      dir,
		DBPath:       filepath.Join(dir, "axis.db"),
		UploadsDir:   filepath.Join(dir, "uploads"),
		UserName:     "",
		DailyGoalMin: 120,
		SeedDemo:     false,
	}
	conn, err := db.Open(cfg.DBPath, cfg.UploadsDir)
	if err != nil {
		t.Fatalf("open db: %v", err)
	}
	t.Cleanup(func() { _ = conn.Close() })

	h := NewServer(conn, cfg).Handler()

	// Fresh startup should have empty collections and onboarded=false
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/bootstrap", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("bootstrap expected 200, got %d", rec.Code)
	}
	var boot model.BootstrapResponse
	_ = json.Unmarshal(rec.Body.Bytes(), &boot)
	if boot.Settings.Onboarded || len(boot.Subjects) != 0 || len(boot.Topics) != 0 {
		t.Fatalf("expected clean state, got onboarded=%v subjects=%d", boot.Settings.Onboarded, len(boot.Subjects))
	}

	// Simplified signup with just name
	patchRec := httptest.NewRecorder()
	h.ServeHTTP(patchRec, httptest.NewRequest(http.MethodPatch, "/api/settings", bytes.NewBufferString(`{"userName":"Pedro","onboarded":true}`)))
	if patchRec.Code != http.StatusOK {
		t.Fatalf("patch settings expected 200, got %d", patchRec.Code)
	}
	var settings model.Settings
	_ = json.Unmarshal(patchRec.Body.Bytes(), &settings)
	if !settings.Onboarded || settings.UserName != "Pedro" {
		t.Fatalf("expected onboarded Pedro, got %+v", settings)
	}
}

func TestPurgeLegacyDemoIfUntouched(t *testing.T) {
	dir := t.TempDir()
	dbPath := filepath.Join(dir, "axis.db")
	uploads := filepath.Join(dir, "uploads")
	conn, err := db.Open(dbPath, uploads)
	if err != nil {
		t.Fatalf("open db: %v", err)
	}
	t.Cleanup(func() { _ = conn.Close() })

	// Simulate an older volume that had legacy demo seed rows
	if err := db.SeedIfEmpty(conn, uploads, "Pedro", 120); err != nil {
		t.Fatalf("seed: %v", err)
	}
	if err := db.PurgeLegacyDemoIfUntouched(conn, uploads); err != nil {
		t.Fatalf("purge: %v", err)
	}

	var subjCount int
	_ = conn.QueryRow(`SELECT COUNT(*) FROM subjects`).Scan(&subjCount)
	if subjCount != 0 {
		t.Fatalf("expected 0 subjects after purge, got %d", subjCount)
	}
}

func TestBidirectionalSyncNoDivergence(t *testing.T) {
	dir := t.TempDir()
	cfg := config.Config{
		Port:         "4729",
		DataDir:      dir,
		DBPath:       filepath.Join(dir, "axis.db"),
		UploadsDir:   filepath.Join(dir, "uploads"),
		DailyGoalMin: 120,
		SeedDemo:     false,
	}
	conn, err := db.Open(cfg.DBPath, cfg.UploadsDir)
	if err != nil {
		t.Fatalf("open db: %v", err)
	}
	t.Cleanup(func() { _ = conn.Close() })
	h := NewServer(conn, cfg).Handler()

	// Desktop creates a subject online
	dRec := httptest.NewRecorder()
	h.ServeHTTP(dRec, httptest.NewRequest(http.MethodPost, "/api/subjects", bytes.NewBufferString(`{"id":"sub-desktop","name":"Cálculo I","category":"Faculdade"}`)))
	if dRec.Code != http.StatusCreated {
		t.Fatalf("desktop create expected 201, got %d", dRec.Code)
	}

	// Mobile was offline and created another subject + topic + inbox item + onboarding
	syncPayload := `{
		"settings": {"userName": "Pedro", "dailyGoalMin": 120, "onboarded": true, "updatedAt": "2026-12-10T01:00:00Z"},
		"subjects": [{"id": "sub-mobile", "name": "Algoritmos", "category": "Faculdade", "weeklyGoalH": 4, "modules": ["Notas"], "updatedAt": "2026-12-10T01:00:00Z", "createdAt": "2026-12-10T01:00:00Z"}],
		"topics": [{"id": "top-mobile", "subjectId": "sub-mobile", "title": "Ordenação", "status": "Estudando", "todayQueue": true, "noteHtml": "<h1>Ordenação</h1>", "resources": [], "updatedAt": "2026-12-10T01:00:00Z", "createdAt": "2026-12-10T01:00:00Z"}],
		"flashcards": [],
		"inbox": [{"id": "in-mobile", "type": "NOTA", "title": "Revisar MergeSort", "url": "", "meta": "Offline", "updatedAt": "2026-12-10T01:00:00Z", "createdAt": "2026-12-10T01:00:00Z"}],
		"deadlines": [],
		"sessions": [{"id": "ses-mobile", "topicId": "top-mobile", "subjectId": "sub-mobile", "durationMin": 25, "mode": "Pomodoro", "startedAt": "2026-12-10T01:00:00Z"}],
		"tombstones": []
	}`

	sRec := httptest.NewRecorder()
	h.ServeHTTP(sRec, httptest.NewRequest(http.MethodPost, "/api/sync", bytes.NewBufferString(syncPayload)))
	if sRec.Code != http.StatusOK {
		t.Fatalf("sync expected 200, got %d: %s", sRec.Code, sRec.Body.String())
	}

	var merged model.BootstrapResponse
	if err := json.Unmarshal(sRec.Body.Bytes(), &merged); err != nil {
		t.Fatalf("decode merged: %v", err)
	}
	if len(merged.Subjects) != 2 || len(merged.Topics) != 1 || len(merged.Inbox) != 1 || merged.Settings.UserName != "Pedro" {
		t.Fatalf("expected merged state with 2 subjects, 1 topic, 1 inbox; got subjects=%d topics=%d inbox=%d", len(merged.Subjects), len(merged.Topics), len(merged.Inbox))
	}

	// Now mobile deletes sub-desktop with a newer tombstone -> deletion propagates
	delSync := `{"tombstones":[{"entity":"subjects","id":"sub-desktop","deletedAt":"2099-01-01T00:00:00Z"}]}`
	delRec := httptest.NewRecorder()
	h.ServeHTTP(delRec, httptest.NewRequest(http.MethodPost, "/api/sync", bytes.NewBufferString(delSync)))
	if delRec.Code != http.StatusOK {
		t.Fatalf("delete sync expected 200, got %d", delRec.Code)
	}
	var afterDel model.BootstrapResponse
	_ = json.Unmarshal(delRec.Body.Bytes(), &afterDel)
	if len(afterDel.Subjects) != 1 || afterDel.Subjects[0].ID != "sub-mobile" {
		t.Fatalf("expected sub-desktop deleted via tombstone, got %+v", afterDel.Subjects)
	}
}
