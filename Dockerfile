# Stage 1: Build React + Vite + Tailwind + PWA frontend
FROM node:22-alpine AS frontend-builder
WORKDIR /src/frontend
COPY frontend/package.json frontend/package-lock.json* ./
RUN npm install
COPY frontend/ ./
RUN npm run build

# Stage 2: Build pure-Go static binary (no CGO needed thanks to modernc.org/sqlite)
FROM golang:1.24-alpine AS backend-builder
ENV GOTOOLCHAIN=auto
WORKDIR /src/backend
COPY backend/go.mod backend/go.sum ./
RUN go mod download
COPY backend/ ./
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/axis ./cmd/axis

# Stage 3: Minimal single-container runtime (~30MB)
FROM alpine:3.21
RUN apk add --no-cache ca-certificates tzdata
WORKDIR /app
COPY --from=backend-builder /out/axis /app/axis
COPY --from=frontend-builder /src/frontend/dist /app/web

ENV PORT=8080
ENV DATA_DIR=/data
ENV STATIC_DIR=/app/web
ENV USER_NAME=Pedro
ENV DAILY_GOAL_MIN=120
ENV SEED_DEMO=true

VOLUME ["/data"]
EXPOSE 8080

CMD ["/app/axis"]
