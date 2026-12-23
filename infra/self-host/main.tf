# The same containers as compose.yaml, built from this checkout.

locals {
  root     = abspath("${path.module}/../..")
  site     = regex("^https?://([^:]+)", var.site_url)[0]
  local_db = var.database_url == null

  # Rebuilds an image when a file that goes into it changes.
  source_id = { for part in ["web", "backend", "documents"] : part => substr(sha256(join("", [
    for f in sort(fileset("${local.root}/${part}", "**")) : "${f}${filesha256("${local.root}/${part}/${f}")}"
    if !can(regex("(^|/)(node_modules|\\.next|\\.venv|__pycache__|\\.pytest_cache|\\.ruff_cache|tests)/|\\.tsbuildinfo$|next-env\\.d\\.ts$", f))
  ])), 0, 12) }

  restart  = "unless-stopped"
  security = ["no-new-privileges:true"]
}

resource "docker_image" "app" {
  for_each = local.source_id
  name     = "${var.name}-${each.key}:${each.value}"
  build {
    context = "${local.root}/${each.key}"
    builder = "default"
  }
  lifecycle {
    create_before_destroy = true
  }
}

resource "docker_image" "caddy" {
  name         = "caddy:2-alpine"
  keep_locally = true
}

resource "docker_image" "postgres" {
  count        = local.local_db ? 1 : 0
  name         = "postgres:17-alpine"
  keep_locally = true
}

resource "docker_network" "app" {
  name = var.name
}

resource "docker_network" "sealed" {
  name     = "${var.name}-sealed"
  internal = true
}

resource "random_password" "database" {
  length  = 32
  special = false
}

resource "random_password" "local_sign_in" {
  length  = 48
  special = false
}

# --- Database

resource "docker_volume" "data" {
  count = local.local_db ? 1 : 0
  name  = "${var.name}-data"
  lifecycle {
    prevent_destroy = true # everyone's resumes. See the README to remove it on purpose
  }
}

resource "docker_container" "db" {
  count   = local.local_db ? 1 : 0
  name    = "${var.name}-db"
  image   = docker_image.postgres[0].image_id
  restart = local.restart
  env     = ["POSTGRES_PASSWORD=${random_password.database.result}"]
  wait    = true
  networks_advanced {
    name    = docker_network.app.id
    aliases = ["db"]
  }
  volumes {
    volume_name    = docker_volume.data[0].name
    container_path = "/var/lib/postgresql/data"
  }
  healthcheck {
    test     = ["CMD-SHELL", "pg_isready -U postgres -h 127.0.0.1"]
    interval = "3s"
    timeout  = "3s"
    retries  = 20
  }
}

# --- Documents: opens files from strangers, so it gets no internet, no secrets and no writable disk

resource "docker_container" "documents" {
  name          = "${var.name}-documents"
  image         = docker_image.app["documents"].image_id
  restart       = local.restart
  read_only     = true
  tmpfs         = { "/tmp" = "size=256m,mode=1777" }
  memory        = 1024
  memory_swap   = 2048 # memory and swap together, which is what Docker picks by itself
  security_opts = local.security
  wait          = true
  networks_advanced {
    name    = docker_network.sealed.id
    aliases = ["documents"]
  }
  capabilities {
    drop = ["ALL"]
  }
  # The provider can't set compose.yaml's limit of 128 processes. This is the nearest it has.
  ulimit {
    name = "nproc"
    soft = 256
    hard = 256
  }
}

# --- Backend

resource "docker_container" "backend" {
  name          = "${var.name}-backend"
  image         = docker_image.app["backend"].image_id
  restart       = local.restart
  command       = ["sh", "-c", "alembic upgrade head && exec uvicorn app.main:create_app --factory --host 0.0.0.0 --port 8000 --no-access-log"]
  security_opts = local.security
  wait          = true
  env = [for name, value in {
    DATABASE_URL          = local.local_db ? "postgresql://postgres:${random_password.database.result}@db:5432/postgres" : var.database_url
    DOCUMENTS_URL         = "http://documents:8001"
    SITE_URL              = var.site_url
    AUTH_MODE             = var.supabase_url == "" ? "local" : "supabase"
    LOCAL_AUTH_SECRET     = random_password.local_sign_in.result
    SUPABASE_URL          = var.supabase_url
    AI_BASE_URL           = var.ai_base_url
    AI_API_KEY            = var.ai_api_key
    AI_MODEL              = var.ai_model
    AI_CHECK_MODEL        = var.ai_check_model
    AI_TIMEOUT_SECONDS    = var.ai_timeout_seconds
    DAILY_TAILORINGS      = var.daily_tailorings
    DAILY_MESSAGES        = var.daily_messages
    MONTHLY_AI_BUDGET_USD = var.monthly_ai_budget_usd
  } : "${name}=${value}"]
  networks_advanced {
    name    = docker_network.app.id
    aliases = ["backend"]
  }
  networks_advanced {
    name    = docker_network.sealed.id
    aliases = ["backend"]
  }
  # Lets ai_base_url point at a model running on this computer.
  host {
    host = "host.docker.internal"
    ip   = "host-gateway"
  }
  capabilities {
    drop = ["ALL"]
  }
  depends_on = [docker_container.db, docker_container.documents]
}

# --- Website

resource "docker_container" "web" {
  name          = "${var.name}-web"
  image         = docker_image.app["web"].image_id
  restart       = local.restart
  security_opts = local.security
  wait          = true
  env = [
    "BACKEND_URL=http://backend:8000",
    "SITE_URL=${var.site_url}",
    "AUTH_MODE=${var.supabase_url == "" ? "local" : "supabase"}",
    "SUPABASE_URL=${var.supabase_url}",
    "SUPABASE_PUBLISHABLE_KEY=${var.supabase_publishable_key}",
  ]
  networks_advanced {
    name    = docker_network.app.id
    aliases = ["web"]
  }
  capabilities {
    drop = ["ALL"]
  }
}

# --- Front door

resource "docker_container" "caddy" {
  name    = "${var.name}-caddy"
  image   = docker_image.caddy.image_id
  user    = "1000:1000"
  restart = local.restart
  env = [
    "SITE_ADDRESS=http://${local.site}:8080", # HTTPS is handled in front of this. See the README
    "XDG_DATA_HOME=/tmp",
    "XDG_CONFIG_HOME=/tmp",
  ]
  networks_advanced {
    name    = docker_network.app.id
    aliases = ["caddy"]
  }
  ports {
    internal = 8080
    external = var.port
    ip       = var.bind_address
  }
  upload {
    file    = "/etc/caddy/Caddyfile"
    content = file("${local.root}/Caddyfile")
  }
  depends_on = [docker_container.web, docker_container.backend]
}
