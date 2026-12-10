# Axis

Hub pessoal multiplataforma (**Web + PWA + Mobile Android/iOS via Capacitor**) para concentrar matérias, anotações em rich-text/Markdown, PDFs lado a lado, prazos, modo foco e revisão espaçada — rodando **tudo em um único container Docker** com backend em **Go** e **SQLite**.

## Recursos principais

- **Splash Screen & Fluxo de Entrada:** animação da marca **Eixo Estelar** se fundindo ao fundo tanto no desktop quanto no mobile, revelando o fluxo de login (E-mail/OAuth visual offline + **cadastro simplificado só com nome** persistido no SQLite).
- **Atmosfera automática por horário e clima:** ajusta automaticamente luz ambiente, estrelas (noite/madrugada), chuva fina (clima chuvoso) e luz solar (manhã) via relógio local + Open-Meteo (com fallback 100% offline).
- **Início limpo com onboarding guiado:** por padrão (`SEED_DEMO=false`), o app inicia vazio e sugere os primeiros passos (criar primeira matéria, cadastrar prazo, capturar no Inbox).
- **Backend Go + SQLite (`backend/`):** Go + `net/http` + `modernc.org/sqlite` (sem CGO, modo WAL) + upload/streaming HTTP de PDFs em `/data/uploads`.
- **Frontend React + Tiptap + Capacitor (`frontend/`):** React 19 + TypeScript + Vite + Tailwind CSS v4 + Tiptap + TanStack Query + Zustand + PWA + Capacitor Android/iOS.

## Rodando com Docker (Recomendado)

```bash
docker compose up --build -d
```

Acesse em `http://localhost:4729`.
O banco SQLite (`axis.db`) e os PDFs enviados ficam salvos no volume Docker `axis_data` (`/data`).

## Port Mobile (Android & iOS via Capacitor)

O projeto em `frontend/` já vem configurado com **Capacitor** (`capacitor.config.ts`), ícones **Eixo Estelar** (`icon-192.png`, `icon-512.png`, `apple-touch-icon.png`), safe-areas e configuração de URL do seu container Docker na tela de entrada (**Servidor**).

```bash
cd frontend
npm install

# Gerar projeto nativo Android e/ou iOS
npm run mobile:add:android
npm run mobile:add:ios

# Compilar web e sincronizar com os projetos nativos
npm run mobile:sync

# Abrir no Android Studio / Xcode para gerar o APK/IPA
npm run mobile:open:android
npm run mobile:open:ios
```

> No celular, toque em **Servidor** no canto superior direito da tela inicial e informe o endereço do seu container Docker na rede local ou Tailscale (ex.: `http://192.168.1.50:4729`).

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
| `USER_NAME` | `""` | Pré-define o nome do usuário (vazio ativa o fluxo inicial) |
| `DAILY_GOAL_MIN` | `120` | Meta diária de estudo em minutos |
| `SEED_DEMO` | `false` | Defina como `true` se quiser popular dados de demonstração |
