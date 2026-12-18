.PHONY: help install dev run lint format typecheck migrate up down

help:  ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-12s\033[0m %s\n", $$1, $$2}'

install:  ## Install the development dependencies
	pip install -e .
	pip install ruff pyright

dev:  ## Start the API with auto reload (port 8100, the one the frontend uses)
	uvicorn app.main:app --reload --port 8100

run:  ## Start the API with uvicorn (port 8100)
	uvicorn app.main:app --host 0.0.0.0 --port 8100

lint:  ## Run ruff check
	ruff check .

format:  ## Format the code with ruff
	ruff format .
	ruff check . --fix

typecheck:  ## Run the pyright type checker
	pyright

migrate:  ## Apply the Alembic migrations
	alembic upgrade head

up:  ## Start the services with Docker
	docker compose up -d --build

down:  ## Stop the services
	docker compose down
