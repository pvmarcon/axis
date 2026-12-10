package config

import (
	"os"
	"path/filepath"
	"strconv"
)

type Config struct {
	Port         string
	DataDir      string
	DBPath       string
	UploadsDir   string
	StaticDir    string
	UserName     string
	DailyGoalMin int
	SeedDemo     bool
}

func Load() Config {
	port := getEnv("PORT", "8080")
	dataDir := getEnv("DATA_DIR", "./data")
	staticDir := getEnv("STATIC_DIR", "")
	userName := getEnv("USER_NAME", "Pedro")
	dailyGoal := getEnvInt("DAILY_GOAL_MIN", 120)
	seedDemo := getEnv("SEED_DEMO", "true") != "false"

	return Config{
		Port:         port,
		DataDir:      dataDir,
		DBPath:       filepath.Join(dataDir, "axis.db"),
		UploadsDir:   filepath.Join(dataDir, "uploads"),
		StaticDir:    staticDir,
		UserName:     userName,
		DailyGoalMin: dailyGoal,
		SeedDemo:     seedDemo,
	}
}

func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func getEnvInt(key string, fallback int) int {
	if v := os.Getenv(key); v != "" {
		if n, err := strconv.Atoi(v); err == nil && n > 0 {
			return n
		}
	}
	return fallback
}
