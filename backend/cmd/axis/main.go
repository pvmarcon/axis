package main

import (
	"log"
	"net/http"
	"time"

	"github.com/pvmarcon/axis/backend/internal/api"
	"github.com/pvmarcon/axis/backend/internal/config"
	"github.com/pvmarcon/axis/backend/internal/db"
)

func main() {
	cfg := config.Load()

	conn, err := db.Open(cfg.DBPath, cfg.UploadsDir)
	if err != nil {
		log.Fatalf("failed to open database: %v", err)
	}
	defer conn.Close()

	if cfg.SeedDemo {
		if err := db.SeedIfEmpty(conn, cfg.UploadsDir, cfg.UserName, cfg.DailyGoalMin); err != nil {
			log.Fatalf("failed to seed database: %v", err)
		}
	} else {
		if err := db.PurgeLegacyDemoIfUntouched(conn, cfg.UploadsDir); err != nil {
			log.Fatalf("failed to purge legacy demo data: %v", err)
		}
	}

	srv := api.NewServer(conn, cfg)
	httpServer := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           srv.Handler(),
		ReadHeaderTimeout: 10 * time.Second,
	}

	log.Printf("Axis Go server listening on :%s (db: %s, uploads: %s)", cfg.Port, cfg.DBPath, cfg.UploadsDir)
	if err := httpServer.ListenAndServe(); err != nil {
		log.Fatalf("server stopped: %v", err)
	}
}
