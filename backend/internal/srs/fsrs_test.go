package srs

import (
	"testing"
	"time"
)

func TestScheduleProgression(t *testing.T) {
	now := time.Date(2026, 12, 9, 12, 0, 0, 0, time.UTC)

	// First time Good -> 1 day
	r1 := Schedule(3, 0, 2.5, 0, 0, now)
	if r1.IntervalDays != 1 || r1.Reps != 1 {
		t.Fatalf("expected 1 day / 1 rep, got %+v", r1)
	}

	// Second time Good -> 4 days
	r2 := Schedule(3, r1.IntervalDays, r1.EaseFactor, r1.Reps, r1.Lapses, now)
	if r2.IntervalDays != 4 || r2.Reps != 2 {
		t.Fatalf("expected 4 days / 2 reps, got %+v", r2)
	}

	// Again -> resets reps and increments lapses, schedules +10m
	rAgain := Schedule(1, r2.IntervalDays, r2.EaseFactor, r2.Reps, r2.Lapses, now)
	if rAgain.Reps != 0 || rAgain.Lapses != 1 || rAgain.HumanLabel != "10 min" {
		t.Fatalf("expected reset on Again, got %+v", rAgain)
	}
}
