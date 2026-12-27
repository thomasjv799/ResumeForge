# Two services. "site" is the front door, website and backend together. "documents" opens files from strangers, so it's
# kept apart: containers in one service share a network and an identity.

data "google_project" "this" {
  project_id = var.project_id
  depends_on = [google_project_service.needed]
}

locals {
  site_service = "${var.name}-site"
  # Google fixes this address in advance, so the site can be told its own name.
  site_url  = coalesce(var.site_url, "https://${local.site_service}-${data.google_project.this.number}.${var.region}.run.app")
  site_host = trimprefix(local.site_url, "https://")

  secret_names = toset(concat(["DATABASE_URL"], var.ai_model == "" ? [] : ["AI_API_KEY"]))

  web_env = {
    BACKEND_URL              = "http://127.0.0.1:8000"
    SITE_URL                 = local.site_url
    AUTH_MODE                = "supabase"
    SUPABASE_URL             = var.supabase_url
    SUPABASE_PUBLISHABLE_KEY = var.supabase_publishable_key
  }
  backend_env = {
    DOCUMENTS_URL         = google_cloud_run_v2_service.documents.uri
    SITE_URL              = local.site_url
    AUTH_MODE             = "supabase"
    SUPABASE_URL          = var.supabase_url
    AI_MODEL              = var.ai_model
    AI_CHECK_MODEL        = var.ai_check_model
    DAILY_TAILORINGS      = var.daily_tailorings
    DAILY_MESSAGES        = var.daily_messages
    MONTHLY_AI_BUDGET_USD = var.monthly_ai_budget_usd
  }
}

resource "google_project_service" "needed" {
  for_each           = toset(["cloudresourcemanager", "compute", "dns", "iam", "run", "secretmanager"])
  service            = "${each.key}.googleapis.com"
  disable_on_destroy = false
}

# --- Who each service runs as. Neither can do anything in the project, except that the site can read its own secrets.

resource "google_service_account" "site" {
  account_id   = "${var.name}-site"
  display_name = "Resume Forge site"
  depends_on   = [google_project_service.needed]
}

resource "google_service_account" "documents" {
  account_id   = "${var.name}-documents"
  display_name = "Resume Forge documents (no access to anything)"
  depends_on   = [google_project_service.needed]
}

# --- Secrets

resource "google_secret_manager_secret" "backend" {
  for_each  = local.secret_names
  secret_id = "${var.name}-${lower(replace(each.key, "_", "-"))}"
  replication {
    auto {}
  }
  depends_on = [google_project_service.needed]
}

resource "google_secret_manager_secret_version" "backend" {
  for_each               = local.secret_names
  secret                 = google_secret_manager_secret.backend[each.key].id
  secret_data_wo         = each.key == "DATABASE_URL" ? var.database_url : var.ai_api_key
  secret_data_wo_version = var.secrets_version
  lifecycle {
    create_before_destroy = true
  }
}

# Not a secret. This is how Cloud Run puts a file into a container it didn't build.
resource "google_secret_manager_secret" "caddyfile" {
  secret_id = "${var.name}-caddyfile"
  replication {
    auto {}
  }
  depends_on = [google_project_service.needed]
}

resource "google_secret_manager_secret_version" "caddyfile" {
  secret      = google_secret_manager_secret.caddyfile.id
  secret_data = file("${path.module}/Caddyfile")
  lifecycle {
    create_before_destroy = true
  }
}

resource "google_secret_manager_secret_iam_member" "site" {
  for_each  = merge({ for k, s in google_secret_manager_secret.backend : k => s.id }, { caddyfile = google_secret_manager_secret.caddyfile.id })
  secret_id = each.value
  role      = "roles/secretmanager.secretAccessor"
  member    = google_service_account.site.member
}

# --- Website, backend and front door

resource "google_cloud_run_v2_service" "site" {
  name                 = local.site_service
  location             = var.region
  ingress              = "INGRESS_TRAFFIC_ALL"
  invoker_iam_disabled = true # a public website. The backend checks who is calling
  deletion_protection  = false

  # Exactly one. Tailoring runs inside the backend after it has answered, and a second copy would mark it as failed.
  scaling {
    min_instance_count = 1
    max_instance_count = 1
  }

  template {
    service_account                  = google_service_account.site.email
    execution_environment            = "EXECUTION_ENVIRONMENT_GEN2"
    timeout                          = "300s"
    max_instance_request_concurrency = 80

    scaling {
      min_instance_count = 1
      max_instance_count = 1
    }

    vpc_access {
      # Only calls to the documents service go this way. Supabase and OpenRouter are reached directly.
      egress = "PRIVATE_RANGES_ONLY"
      network_interfaces {
        network    = google_compute_network.this.id
        subnetwork = google_compute_subnetwork.site.id
      }
    }

    volumes {
      name = "caddyfile"
      secret {
        secret       = google_secret_manager_secret.caddyfile.secret_id
        default_mode = 292 # 0444
        items {
          path    = "Caddyfile"
          version = google_secret_manager_secret_version.caddyfile.version
        }
      }
    }

    containers {
      name       = "caddy"
      image      = "docker.io/library/caddy:2-alpine"
      depends_on = ["web", "backend"]
      ports {
        container_port = 8080
      }
      env {
        name  = "SITE_HOST"
        value = local.site_host
      }
      volume_mounts {
        name       = "caddyfile"
        mount_path = "/etc/caddy"
      }
      resources {
        limits   = { cpu = "500m", memory = "256Mi" }
        cpu_idle = false # keeps the processor on between requests, for the work that runs after an answer
      }
      startup_probe {
        tcp_socket {
          port = 8080
        }
      }
    }

    containers {
      name  = "web"
      image = "${var.image_prefix}-web:${var.image_tag}"
      dynamic "env" {
        for_each = local.web_env
        content {
          name  = env.key
          value = env.value
        }
      }
      resources {
        limits   = { cpu = "500m", memory = "512Mi" }
        cpu_idle = false
      }
      startup_probe {
        period_seconds    = 5
        failure_threshold = 24
        http_get {
          path = "/api/health"
          port = 3000
        }
      }
    }

    containers {
      name    = "backend"
      image   = "${var.image_prefix}-backend:${var.image_tag}"
      command = ["sh", "-c"]
      args    = ["alembic upgrade head && exec uvicorn app.main:create_app --factory --host 0.0.0.0 --port 8000 --no-access-log"]
      dynamic "env" {
        for_each = local.backend_env
        content {
          name  = env.key
          value = env.value
        }
      }
      dynamic "env" {
        for_each = local.secret_names
        content {
          name = env.value
          value_source {
            secret_key_ref {
              secret  = google_secret_manager_secret.backend[env.value].secret_id
              version = google_secret_manager_secret_version.backend[env.value].version
            }
          }
        }
      }
      resources {
        limits   = { cpu = "1000m", memory = "1Gi" }
        cpu_idle = false
      }
      startup_probe {
        period_seconds    = 5
        failure_threshold = 24
        http_get {
          path = "/health"
          port = 8000
        }
      }
    }
  }

  depends_on = [
    google_secret_manager_secret_iam_member.site,
    google_dns_record_set.run_app,
    google_dns_record_set.run_app_names,
  ]
}

# --- Documents: no internet, no secrets, and only reachable from this project's network

resource "google_cloud_run_v2_service" "documents" {
  name                 = "${var.name}-documents"
  location             = var.region
  ingress              = "INGRESS_TRAFFIC_INTERNAL_ONLY"
  invoker_iam_disabled = true # the ingress line above is what keeps others out
  deletion_protection  = false

  template {
    service_account = google_service_account.documents.email
    # Confining LaTeX needs Landlock, a feature of a full Linux kernel. The first generation doesn't have one.
    execution_environment            = "EXECUTION_ENVIRONMENT_GEN2"
    timeout                          = "60s"
    max_instance_request_concurrency = 4

    scaling {
      min_instance_count = 0
      max_instance_count = 2
    }

    vpc_access {
      egress = "ALL_TRAFFIC"
      network_interfaces {
        network    = google_compute_network.this.id
        subnetwork = google_compute_subnetwork.documents.id
        tags       = [local.sealed_tag]
      }
    }

    containers {
      image = "${var.image_prefix}-documents:${var.image_tag}"
      ports {
        container_port = 8001
      }
      resources {
        limits            = { cpu = "1000m", memory = "2Gi" } # temporary files count as memory
        cpu_idle          = true
        startup_cpu_boost = true
      }
      # /health fails when LaTeX can't be confined, so an unsafe version never starts.
      startup_probe {
        period_seconds    = 5
        failure_threshold = 12
        http_get {
          path = "/health"
          port = 8001
        }
      }
    }
  }

  depends_on = [google_compute_firewall.sealed]
}
