package srs

import (
	"fmt"
	"math"
	"time"
)

// Rating: 1 = De novo, 2 = Difícil, 3 = Bom, 4 = Fácil
type ScheduleResult struct {
	IntervalDays float64
	EaseFactor   float64
	Reps         int
	Lapses       int
	NextReviewAt time.Time
	HumanLabel   string
}

func Schedule(rating int, prevInterval float64, prevEase float64, reps int, lapses int, now time.Time) ScheduleResult {
	if prevEase < 1.3 {
		prevEase = 2.5
	}

	var nextInterval float64
	nextEase := prevEase
	nextReps := reps
	nextLapses := lapses

	switch rating {
	case 1: // De novo
		nextInterval = 10.0 / (24.0 * 60.0) // 10 minutes
		nextEase = math.Max(1.3, prevEase-0.2)
		nextReps = 0
		nextLapses++
		return ScheduleResult{
			IntervalDays: nextInterval,
			EaseFactor:   nextEase,
			Reps:         nextReps,
			Lapses:       nextLapses,
			NextReviewAt: now.Add(10 * time.Minute),
			HumanLabel:   "10 min",
		}
	case 2: // Difícil
		if reps == 0 {
			nextInterval = 1
		} else {
			nextInterval = math.Max(1, math.Round(prevInterval*1.2))
		}
		nextEase = math.Max(1.3, prevEase-0.15)
		nextReps++
	case 3: // Bom
		if reps == 0 {
			nextInterval = 1
		} else if reps == 1 {
			nextInterval = 4
		} else {
			nextInterval = math.Max(1, math.Round(prevInterval*prevEase))
		}
		nextReps++
	case 4: // Fácil
		if reps == 0 {
			nextInterval = 4
		} else {
			nextInterval = math.Max(4, math.Round(prevInterval*prevEase*1.3))
		}
		nextEase = math.Min(3.0, prevEase+0.15)
		nextReps++
	default:
		nextInterval = 1
	}

	days := int(math.Max(1, math.Round(nextInterval)))
	label := fmt.Sprintf("%d dia", days)
	if days > 1 {
		label = fmt.Sprintf("%d dias", days)
	}

	return ScheduleResult{
		IntervalDays: float64(days),
		EaseFactor:   nextEase,
		Reps:         nextReps,
		Lapses:       nextLapses,
		NextReviewAt: now.Add(time.Duration(days) * 24 * time.Hour),
		HumanLabel:   label,
	}
}
