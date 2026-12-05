.PHONY: dev-be dev-fe test-be test-fe lint-fe build-fe check

dev-be:
	cd backend && cargo run

dev-fe:
	cd frontend && bun run dev -- --hostname 0.0.0.0 --port 3001

test-be:
	cd backend && cargo fmt --all -- --check && cargo clippy --all-targets -- -D warnings && cargo test

test-fe:
	cd frontend && bun test

lint-fe:
	cd frontend && bunx tsc --noEmit && bun run lint

build-fe:
	cd frontend && bun run build

check: test-be lint-fe test-fe build-fe
