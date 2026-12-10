package db

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"
	"time"
)

// PurgeLegacyDemoIfUntouched removes previously seeded demo records if SEED_DEMO is disabled
// and the user has not created any custom subjects yet, ensuring a genuinely clean first-time state.
func PurgeLegacyDemoIfUntouched(conn *sql.DB, uploadsDir string) error {
	var hasLegacyDemo int
	if err := conn.QueryRow(`SELECT COUNT(*) FROM subjects WHERE id IN ('sub-ed','sub-ts','sub-dir','sub-en')`).Scan(&hasLegacyDemo); err != nil {
		return err
	}
	if hasLegacyDemo == 0 {
		return nil
	}
	var customSubjects int
	if err := conn.QueryRow(`SELECT COUNT(*) FROM subjects WHERE id NOT IN ('sub-ed','sub-ts','sub-dir','sub-en')`).Scan(&customSubjects); err != nil {
		return err
	}
	if customSubjects > 0 {
		return nil
	}

	tx, err := conn.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	tables := []string{"study_sessions", "flashcards", "resources", "topics", "deadlines", "inbox_items", "subjects", "settings"}
	for _, tbl := range tables {
		if _, err := tx.Exec(`DELETE FROM ` + tbl); err != nil {
			return err
		}
	}
	if err := tx.Commit(); err != nil {
		return err
	}
	_ = os.Remove(filepath.Join(uploadsDir, "sample-avl.pdf"))
	return nil
}

func SeedIfEmpty(conn *sql.DB, uploadsDir, defaultUser string, defaultGoal int) error {
	// Ensure settings defaults exist
	_, _ = conn.Exec(`INSERT OR IGNORE INTO settings (key, value) VALUES ('user_name', ?)`, defaultUser)
	_, _ = conn.Exec(`INSERT OR IGNORE INTO settings (key, value) VALUES ('daily_goal_min', ?)`, fmt.Sprintf("%d", defaultGoal))

	var count int
	if err := conn.QueryRow(`SELECT COUNT(*) FROM subjects`).Scan(&count); err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	now := time.Now().UTC()
	nowISO := now.Format(time.RFC3339)
	dueNow := now.Add(-1 * time.Hour).Format(time.RFC3339)

	// Create a valid minimal sample PDF in uploadsDir so Split View PDF works immediately out of the box!
	samplePDFName := "Aula_07_Arvores_AVL.pdf"
	samplePDFPath := filepath.Join(uploadsDir, "sample-avl.pdf")
	pdfSize := writeSamplePDF(samplePDFPath)

	tx, err := conn.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	subjects := [][]any{
		{"sub-ed", "Estruturas de Dados", "Faculdade", 6.0, `["PDFs","Prazos","Código"]`, nowISO},
		{"sub-ts", "TypeScript & Arquitetura", "Programação", 5.0, `["Código","Links"]`, nowISO},
		{"sub-dir", "Direito Constitucional", "Concurso", 4.0, `["Revisão SRS","PDFs"]`, nowISO},
		{"sub-en", "Inglês Técnico", "Idiomas", 3.0, `["Flashcards","Notas"]`, nowISO},
	}
	for _, s := range subjects {
		if _, err := tx.Exec(`INSERT INTO subjects (id, name, category, weekly_goal_h, modules_json, created_at) VALUES (?, ?, ?, ?, ?, ?)`, s...); err != nil {
			return err
		}
	}

	bstNote := `<h1>Árvores Binárias de Busca e Balanceamento AVL</h1>
<p>Uma <strong>BST</strong> preserva uma invariante simples: todos os nós à esquerda possuem chave menor que a raiz e todos à direita possuem chave maior.</p>
<blockquote><p>No pior caso, inserções ordenadas degeneram a BST em lista ligada com custo <code>O(n)</code>. A árvore <strong>AVL</strong> mantém o fator de balanceamento em <code>{-1, 0, +1}</code>, garantindo altura logarítmica.</p></blockquote>
<h2>Complexidade e rotações</h2>
<ul><li><p>Busca, inserção e remoção balanceadas em <code>O(log n)</code>.</p></li><li><p>Rotações simples (LL, RR) e duplas (LR, RL) executam em tempo constante <code>O(1)</code>.</p></li></ul>
<h2>Implementação em Go</h2>
<pre><code>type Node struct {
    Value  int
    Left   *Node
    Right  *Node
    Height int
}

func balanceFactor(n *Node) int {
    if n == nil { return 0 }
    return height(n.Left) - height(n.Right)
}</code></pre>`

	topics := [][]any{
		{"top-bst", "sub-ed", "Árvores Binárias de Busca e Balanceamento AVL", "Estudando", "Hoje", "Em 2 dias", 1, 0, bstNote, nowISO, nowISO},
		{"top-grafos", "sub-ed", "Grafos: BFS, DFS e Caminho Mínimo de Dijkstra", "A estudar", "Em 5 dias", "Próx. semana", 0, 0, `<h1>Grafos: BFS, DFS e Dijkstra</h1><p>Use <strong>BFS</strong> para menor caminho sem peso e <strong>Dijkstra</strong> com heap mínimo para pesos não-negativos.</p>`, nowISO, nowISO},
		{"top-go-sqlite", "sub-ts", "Go + SQLite em container único Docker", "Estudando", "Amanhã", "—", 1, 1, `<h1>Go + SQLite no Docker</h1><p>Com <code>modernc.org/sqlite</code> e <code>PRAGMA journal_mode = WAL</code>, o backend roda sem CGO em uma imagem Alpine de ~25MB.</p>`, nowISO, nowISO},
		{"top-zod", "sub-ts", "Contratos tipados entre Go e React TypeScript", "Dominado", "Em 14 dias", "—", 0, 0, `<h1>Contratos tipados</h1><p>Manter DTOs limpos e respostas JSON previsíveis simplifica o cache no TanStack Query.</p>`, nowISO, nowISO},
		{"top-art5", "sub-dir", "Art. 5º — Direitos e Garantias Fundamentais", "Revisando", "Hoje", "Sábado", 1, 0, `<h1>Art. 5º — CF/88</h1><blockquote><p>Remédios Constitucionais: <strong>Habeas Corpus</strong>, <strong>Habeas Data</strong> e <strong>Mandado de Segurança</strong>.</p></blockquote>`, nowISO, nowISO},
		{"top-en", "sub-en", "Vocabulário de Technical Writing e Code Review", "Revisando", "Hoje", "—", 0, 0, `<h1>Code Review Vocabulary</h1><ul><li><p><strong>Nit:</strong> sugestão menor de legibilidade que não bloqueia aprovação.</p></li><li><p><strong>Trade-off:</strong> equilíbrio deliberado entre escolhas arquiteturais.</p></li></ul>`, nowISO, nowISO},
	}
	for _, t := range topics {
		if _, err := tx.Exec(`INSERT INTO topics (id, subject_id, title, status, next_review, due_date, today_queue, done_today, note_html, updated_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, t...); err != nil {
			return err
		}
	}

	resources := [][]any{
		{"res-1", "top-bst", "PDF", samplePDFName, "/api/files/res-1", "sample-avl.pdf", fmt.Sprintf("PDF local · %.1f KB", float64(pdfSize)/1024.0), pdfSize, nowISO},
		{"res-2", "top-bst", "LINK", "Visualgo — BST & AVL Interactive", "https://visualgo.net/en/bst", "", "visualgo.net", 0, nowISO},
		{"res-3", "top-go-sqlite", "LINK", "modernc.org/sqlite Documentation", "https://pkg.go.dev/modernc.org/sqlite", "", "pkg.go.dev", 0, nowISO},
	}
	for _, r := range resources {
		if _, err := tx.Exec(`INSERT INTO resources (id, topic_id, type, title, url, file_path, meta, size_bytes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, r...); err != nil {
			return err
		}
	}

	cards := [][]any{
		{"fc-1", "sub-ed", "top-bst", "Qual é a condição de balanceamento de uma árvore AVL e a complexidade resultante da busca?", "O fator de balanceamento FB = h(esq) - h(dir) permanece em {-1, 0, +1} em todos os nós, garantindo altura e busca O(log n) no pior caso.", 0, 2.5, 0, 0, dueNow, nowISO},
		{"fc-2", "sub-ed", "top-bst", "Quando aplicar rotação dupla (LR ou RL) em vez de rotação simples?", "Quando o nó desbalanceado e seu filho mais alto apresentam sinais opostos de fator de balanceamento (por exemplo, pai +2 e filho esquerdo -1).", 0, 2.5, 0, 0, dueNow, nowISO},
		{"fc-3", "sub-dir", "top-art5", "Qual remédio constitucional assegura o conhecimento ou retificação de dados pessoais em registros públicos?", "Habeas Data (Art. 5º, LXXII, CF/88). É gratuito e pressupõe prévia negativa administrativa.", 0, 2.5, 0, 0, dueNow, nowISO},
		{"fc-4", "sub-en", "top-en", "O que indica o prefixo \"nit\" em um comentário de revisão de código?", "Uma sugestão pontual de estilo ou legibilidade que não impede a aprovação do pull request.", 0, 2.5, 0, 0, dueNow, nowISO},
	}
	for _, c := range cards {
		if _, err := tx.Exec(`INSERT INTO flashcards (id, subject_id, topic_id, front, back, interval_days, ease_factor, reps, lapses, next_review_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, c...); err != nil {
			return err
		}
	}

	inbox := [][]any{
		{"in-1", "LINK", "Local-First Software and SQLite Durability", "https://www.inkandswitch.com/local-first/", "inkandswitch.com", nowISO},
		{"in-2", "NOTA", "Adicionar atalho de teclado para criar flashcard direto do texto selecionado", "", "Nota rápida", nowISO},
		{"in-3", "LINK", "Go 1.24 net/http Routing Patterns", "https://go.dev/blog/routing-enhancements", "go.dev", nowISO},
	}
	for _, i := range inbox {
		if _, err := tx.Exec(`INSERT INTO inbox_items (id, type, title, url, meta, created_at) VALUES (?, ?, ?, ?, ?, ?)`, i...); err != nil {
			return err
		}
	}

	deadlines := [][]any{
		{"dl-1", "sub-ed", "Prova P2 — Árvores e Grafos", "Qui · 19:00", "Prova", 1, 0, nowISO},
		{"dl-2", "sub-ed", "Entrega Lista de Exercícios 4 (AVL)", "Amanhã · 23:59", "Entrega", 1, 0, nowISO},
		{"dl-3", "sub-dir", "Simulado 03 — Direito Constitucional", "Sáb · 09:00", "Simulado", 0, 0, nowISO},
		{"dl-4", "sub-ts", "Subir container Docker do Axis", "Próx. seg", "Marco", 0, 0, nowISO},
	}
	for _, d := range deadlines {
		if _, err := tx.Exec(`INSERT INTO deadlines (id, subject_id, title, due_label, type, urgent, done, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, d...); err != nil {
			return err
		}
	}

	// Seed realistic study sessions over the last 28 days so Constância charts & heatmap render immediately
	type seedSess struct {
		daysAgo int
		topicID string
		subID   string
		mins    int
		mode    string
	}
	sessions := []seedSess{
		{0, "top-bst", "sub-ed", 50, "Deep Focus"},
		{0, "top-go-sqlite", "sub-ts", 30, "Pomodoro"},
		{1, "top-bst", "sub-ed", 75, "Deep Focus"},
		{1, "top-art5", "sub-dir", 60, "Revisão + PDF"},
		{2, "top-go-sqlite", "sub-ts", 85, "Deep Focus"},
		{2, "top-en", "sub-en", 45, "Flashcards"},
		{3, "top-bst", "sub-ed", 90, "Deep Focus"},
		{4, "top-art5", "sub-dir", 55, "Pomodoro"},
		{4, "top-go-sqlite", "sub-ts", 65, "Deep Focus"},
		{5, "top-bst", "sub-ed", 55, "Pomodoro"},
		{5, "top-en", "sub-en", 45, "Flashcards"},
		{6, "top-art5", "sub-dir", 40, "Revisão"},
		{7, "top-go-sqlite", "sub-ts", 90, "Deep Focus"},
		{8, "top-bst", "sub-ed", 110, "Deep Focus"},
		{9, "top-en", "sub-en", 50, "Flashcards"},
		{11, "top-art5", "sub-dir", 75, "Pomodoro"},
		{12, "top-bst", "sub-ed", 120, "Deep Focus"},
		{13, "top-go-sqlite", "sub-ts", 65, "Pomodoro"},
		{15, "top-bst", "sub-ed", 95, "Deep Focus"},
		{17, "top-art5", "sub-dir", 80, "Revisão"},
		{19, "top-go-sqlite", "sub-ts", 105, "Deep Focus"},
		{21, "top-en", "sub-en", 45, "Flashcards"},
		{24, "top-bst", "sub-ed", 115, "Deep Focus"},
		{26, "top-art5", "sub-dir", 70, "Pomodoro"},
	}
	for idx, s := range sessions {
		ts := now.AddDate(0, 0, -s.daysAgo).Format(time.RFC3339)
		if _, err := tx.Exec(`INSERT INTO study_sessions (id, topic_id, subject_id, duration_min, mode, started_at) VALUES (?, ?, ?, ?, ?, ?)`,
			fmt.Sprintf("ses-seed-%02d", idx+1), s.topicID, s.subID, s.mins, s.mode, ts); err != nil {
			return err
		}
	}

	return tx.Commit()
}

// writeSamplePDF creates a clean, valid single-page PDF file for testing the split-view PDF reader immediately.
func writeSamplePDF(path string) int64 {
	content := `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >> endobj
4 0 obj << /Length 518 >>
stream
BT
/F2 18 Tf 56 720 Td (Aula 07 - Arvores Binarias de Busca e AVL) Tj
/F1 11 Tf 0 -28 Td (Universidade - Estruturas de Dados II) Tj
0 -34 Td (1. Invariante de Balanceamento) Tj
0 -18 Td (Uma arvore AVL e uma BST auto-balanceavel na qual, para cada no,) Tj
0 -16 Td (a diferenca entre as alturas das subarvores esquerda e direita) Tj
0 -16 Td (permanece em {-1, 0, +1}, garantindo altura h = O(log n).) Tj
0 -30 Td (2. Regra Pratica de Rotacoes) Tj
0 -18 Td (- Sinais iguais (+2 e +1): Rotacao Simples (LL ou RR).) Tj
0 -16 Td (- Sinais opostos (+2 e -1): Rotacao Dupla (LR ou RL).) Tj
0 -30 Td (3. Exercicio 4) Tj
0 -18 Td (Insira a sequencia [10, 20, 30, 15, 25] registrando cada rotacao.) Tj
ET
endstream
endobj
5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj
6 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj
xref
0 7
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
0000000241 00000 n 
0000000811 00000 n 
0000000879 00000 n 
trailer << /Size 7 /Root 1 0 R >>
startxref
952
%%EOF
`
	if err := os.WriteFile(path, []byte(content), 0o644); err != nil {
		return 0
	}
	return int64(len(content))
}
