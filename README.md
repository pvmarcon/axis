# Axis

Hub pessoal multiplataforma (Web + PWA, pronto para empacotar em Mobile/Desktop) para concentrar matérias, anotações em rich-text/Markdown, PDFs lado a lado, prazos, modo foco e revisão espaçada — rodando **tudo em um único container Docker** com backend em **Go** e **SQLite**.

## Stack

- **Backend (`backend/`):** Go + `net/http` (stdlib) + `modernc.org/sqlite` (pure-Go, sem CGO, modo WAL) + upload/streaming HTTP de PDFs em `/data/uploads`.
- **Frontend (`frontend/`):** React 19 + TypeScript + Vite + Tailwind CSS v4 + Tiptap + TanStack Query + Zustand + PWA (`vite-plugin-pwa`) + fontes locais (`Newsreader`, `Inter`, `JetBrains Mono`).
- **Infra:** 1 único container Docker multi-stage (`Dockerfile` + `docker-compose.yml`) persistindo banco e PDFs em `/data`.

## Rodando com Docker (Recomendado)

```bash
docker compose up --build -d
```

Acesse em `http://localhost:4729`.
O banco SQLite (`axis.db`) e os PDFs enviados ficam salvos no volume Docker `axis_data` (`/data`).

## Desenvolvimento local

Terminal 1 — Backend Go (porta `4729`):
```bash
cd backend
DATA_DIR=./data go run ./cmd/axis
```

Terminal 2 — Frontend Vite (porta `5173`, com proxy automático `/api` → `:4729`):
```bash
cd frontend
npm install
npm run dev
```

## Variáveis de ambiente

| Variável | Padrão | Descrição |
| :--- | :--- | :--- |
| `PORT` | `4729` | Porta HTTP do servidor Go |
| `DATA_DIR` | `./data` (`/data` no Docker) | Diretório persistente do `axis.db` e `uploads/` |
| `STATIC_DIR` | *(vazio em dev)* | Caminho do `dist/` do frontend servido em produção |
| `USER_NAME` | `Pedro` | Nome usado nas saudações contextuais |
| `DAILY_GOAL_MIN` | `120` | Meta diária de estudo em minutos |
| `SEED_DEMO` | `true` | Popula dados iniciais (e um PDF de exemplo) se o banco estiver vazio |
