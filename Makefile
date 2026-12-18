.PHONY: dev build test up down

dev:
	cd web && bun run dev

build:
	cd web && bun run build

test:
	cd web && bun run typecheck && bun run lint && bun run test

up:
	docker compose pull && docker compose up -d

down:
	docker compose down
