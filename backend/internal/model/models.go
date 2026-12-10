package model

type Settings struct {
	UserName     string `json:"userName"`
	DailyGoalMin int    `json:"dailyGoalMin"`
	Onboarded    bool   `json:"onboarded"`
	UpdatedAt    string `json:"updatedAt,omitempty"`
}

type Subject struct {
	ID           string   `json:"id"`
	Name         string   `json:"name"`
	Category     string   `json:"category"`
	WeeklyGoalH  float64  `json:"weeklyGoalH"`
	Modules      []string `json:"modules"`
	StudiedWeekH float64  `json:"studiedWeekH"`
	TopicCount   int      `json:"topicCount"`
	DoneCount    int      `json:"doneCount"`
	UpdatedAt    string   `json:"updatedAt"`
	CreatedAt    string   `json:"createdAt"`
}

type Resource struct {
	ID        string `json:"id"`
	TopicID   string `json:"topicId"`
	Type      string `json:"type"` // PDF | LINK | VÍDEO | NOTA
	Title     string `json:"title"`
	URL       string `json:"url"`
	FilePath  string `json:"filePath,omitempty"`
	Meta      string `json:"meta"`
	SizeBytes int64  `json:"sizeBytes"`
	UpdatedAt string `json:"updatedAt"`
	CreatedAt string `json:"createdAt"`
}

type Topic struct {
	ID         string     `json:"id"`
	SubjectID  string     `json:"subjectId"`
	Title      string     `json:"title"`
	Status     string     `json:"status"` // A estudar | Estudando | Revisando | Dominado
	NextReview string     `json:"nextReview"`
	DueDate    string     `json:"dueDate"`
	TodayQueue bool       `json:"todayQueue"`
	DoneToday  bool       `json:"doneToday"`
	NoteHTML   string     `json:"noteHtml"`
	Resources  []Resource `json:"resources"`
	UpdatedAt  string     `json:"updatedAt"`
	CreatedAt  string     `json:"createdAt"`
}

type Flashcard struct {
	ID           string  `json:"id"`
	SubjectID    string  `json:"subjectId"`
	TopicID      string  `json:"topicId"`
	Front        string  `json:"front"`
	Back         string  `json:"back"`
	IntervalDays float64 `json:"intervalDays"`
	EaseFactor   float64 `json:"easeFactor"`
	Reps         int     `json:"reps"`
	Lapses       int     `json:"lapses"`
	NextReviewAt string  `json:"nextReviewAt"`
	Due          bool    `json:"due"`
	UpdatedAt    string  `json:"updatedAt"`
	CreatedAt    string  `json:"createdAt"`
}

type InboxItem struct {
	ID        string `json:"id"`
	Type      string `json:"type"`
	Title     string `json:"title"`
	URL       string `json:"url"`
	Meta      string `json:"meta"`
	UpdatedAt string `json:"updatedAt"`
	CreatedAt string `json:"createdAt"`
}

type Deadline struct {
	ID        string `json:"id"`
	SubjectID string `json:"subjectId"`
	Title     string `json:"title"`
	DueLabel  string `json:"date"`
	Type      string `json:"type"`
	Urgent    bool   `json:"urgent"`
	Done      bool   `json:"done"`
	UpdatedAt string `json:"updatedAt"`
	CreatedAt string `json:"createdAt"`
}

type StudySession struct {
	ID          string `json:"id"`
	TopicID     string `json:"topicId"`
	TopicTitle  string `json:"topicTitle"`
	SubjectID   string `json:"subjectId"`
	SubjectName string `json:"subjectName"`
	DurationMin int    `json:"durationMin"`
	Mode        string `json:"mode"`
	StartedAt   string `json:"startedAt"`
	UpdatedAt   string `json:"updatedAt,omitempty"`
}

type Tombstone struct {
	Entity    string `json:"entity"`
	ID        string `json:"id"`
	DeletedAt string `json:"deletedAt"`
}

type ChartPoint struct {
	Day     string `json:"day"`
	Short   string `json:"short"`
	Mins    int    `json:"mins"`
	Subject string `json:"subject"`
}

type HeatmapCell struct {
	Date  string `json:"date"`
	Label string `json:"label"`
	Mins  int    `json:"mins"`
	Level int    `json:"level"`
}

type SubjectDistribution struct {
	SubjectID    string  `json:"subjectId"`
	Name         string  `json:"name"`
	StudiedWeekH float64 `json:"studiedWeekH"`
	WeeklyGoalH  float64 `json:"weeklyGoalH"`
}

type StatsResponse struct {
	StudiedTodayMin int                   `json:"studiedTodayMin"`
	DailyGoalMin    int                   `json:"dailyGoalMin"`
	StudiedWeekMin  int                   `json:"studiedWeekMin"`
	WeekDeltaPct    int                   `json:"weekDeltaPct"`
	StreakDays      int                   `json:"streakDays"`
	BestStreakDays  int                   `json:"bestStreakDays"`
	RetentionPct    int                   `json:"retentionPct"`
	StorageBytes    int64                 `json:"storageBytes"`
	PDFCount        int                   `json:"pdfCount"`
	Chart14d        []ChartPoint          `json:"chart14d"`
	Chart4w         []ChartPoint          `json:"chart4w"`
	Heatmap         []HeatmapCell         `json:"heatmap"`
	Distribution    []SubjectDistribution `json:"distribution"`
	RecentSessions  []StudySession        `json:"recentSessions"`
}

type BootstrapResponse struct {
	Settings   Settings       `json:"settings"`
	Subjects   []Subject      `json:"subjects"`
	Topics     []Topic        `json:"topics"`
	Flashcards []Flashcard    `json:"flashcards"`
	Inbox      []InboxItem    `json:"inbox"`
	Deadlines  []Deadline     `json:"deadlines"`
	Sessions   []StudySession `json:"sessions"`
	Tombstones []Tombstone    `json:"tombstones"`
	Stats      StatsResponse  `json:"stats"`
	ServerTime string         `json:"serverTime"`
}

type SyncRequest struct {
	Settings   *Settings      `json:"settings,omitempty"`
	Subjects   []Subject      `json:"subjects"`
	Topics     []Topic        `json:"topics"`
	Flashcards []Flashcard    `json:"flashcards"`
	Inbox      []InboxItem    `json:"inbox"`
	Deadlines  []Deadline     `json:"deadlines"`
	Sessions   []StudySession `json:"sessions"`
	Tombstones []Tombstone    `json:"tombstones"`
}
