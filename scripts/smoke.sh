#!/bin/sh
# Tries the whole running app: website, API, PDF building and the connector. Start it first with: docker compose up --build
# Uses one of today's tailorings, and deletes what it made.
set -e
cd "$(dirname "$0")/.."
docker compose exec -T documents .venv/bin/python - <<'PYTHON'
import socket
for place in (("1.1.1.1", 443), ("db", 5432)):
    try:
        socket.create_connection(place, 3)
    except OSError:
        continue
    raise SystemExit(f"FAIL  the PDF service can reach {place[0]}")
print("ok    the PDF service has no internet and no database")
PYTHON
docker compose exec -T backend python - < scripts/smoke.py
