# Resume Forge

Tailor a resume to a job without adding anything you didn't do. Bring a LaTeX, PDF or Word resume, save a job
posting, decide each suggested edit, and download the result. Claude or another AI app can do the same work
through MCP.

This is a prototype. The [spec](docs/specs/2026-12-22-prototype.md) says what it does and doesn't do yet. The
[first plan](docs/original-plan.md) from March is kept for reference and no longer describes the code.

## Try it

You need Docker. The first build downloads LaTeX packages and takes about 15 minutes.

```bash
docker compose up --build
```

Open http://localhost:8080 and choose **Continue as Alex**. Nothing needs to be filled in: you're signed in as a
made-up person, and simple rules suggest the edits until you connect an AI.

`docker compose down` stops it. Adding `-v` also deletes everything saved in it.

## Connect an AI

**Claude, through MCP.** In Settings, make a token and run the `claude mcp add …` command it shows. Claude then writes
the edits with your own Claude plan. Try: *"Tailor my resume to the Acme job in Resume Forge."*

**The website's own AI.** Copy `.env.example` to `.env`, then either

- **OpenRouter:** set `AI_API_KEY` and `AI_MODEL`. Put a spending limit on the key as well.
- **A model on this computer:** set `AI_BASE_URL=http://host.docker.internal:11434/v1` and `AI_MODEL` to an Ollama model.

Run `docker compose up -d` again. Edits are only marked as checked when both the code and the AI agree that they add nothing.

## Turn on Google sign-in

1. Make a [Supabase](https://supabase.com/dashboard) project. Its JWT signing key must be an asymmetric one (ES256 or RS256).
2. In Google Cloud, make an OAuth client for a web application. Its redirect address is
   `https://YOUR-PROJECT.supabase.co/auth/v1/callback`.
3. In Supabase, turn on the Google provider with that client, set the Site URL, and add
   `http://localhost:8080/auth/callback` to the redirect addresses.
4. In `.env`, set `AUTH_MODE=supabase`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and, to keep the data in Supabase, `DATABASE_URL`.
5. For AI apps to sign in by themselves, turn on Supabase's OAuth server with dynamic client registration, and set its
   authorization path to `/connect`.

Steps 1 to 5 have not been tried with a real project yet.

## How it fits together

| Folder | What it is |
| --- | --- |
| `web/` | The website. Next.js |
| `backend/` | API, assistant, MCP connector and all the rules. Python, FastAPI, Postgres |
| `documents/` | Reads uploads and builds PDFs, with no internet, no secrets and each build confined to its own folder |
| `infra/` | Terraform for [hosting it](infra/README.md) yourself, on AWS or on Google Cloud Run |

Building PDFs needs Linux 5.13 or later with Landlock, which Docker Desktop has.

## Work on it

```bash
cd backend && uv run pytest -q        # starts its own Postgres in Docker
cd web && npm ci && npm test
docker build --target test -t documents-test documents && docker run --rm --network none documents-test
scripts/smoke.sh                      # tries the running app
```

After changing the API: `cd backend && uv run python -m scripts.export_openapi`, then `cd web && npm run api:types`.
