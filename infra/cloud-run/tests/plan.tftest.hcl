# terraform test: checks the plan against made-up Google answers. Needs no account and creates nothing.

mock_provider "google" {
  mock_data "google_project" {
    defaults = { number = "123456789" }
  }
  mock_resource "google_service_account" {
    defaults = { member = "serviceAccount:test@test-project.iam.gserviceaccount.com" }
  }
}

variables {
  project_id               = "test-project"
  image_tag                = "0123456789abcdef0123456789abcdef01234567"
  supabase_url             = "https://test.supabase.co"
  supabase_publishable_key = "public"
  database_url             = "postgresql://user:pass@example.com/postgres"
}

run "site" {
  command = apply
  assert {
    condition     = output.site_url == "https://resume-forge-site-123456789.us-central1.run.app"
    error_message = "The site must know the address Google will give it."
  }
  assert {
    condition     = google_cloud_run_v2_service.site.template[0].scaling[0].max_instance_count == 1 && google_cloud_run_v2_service.site.template[0].scaling[0].min_instance_count == 1
    error_message = "The backend must run as exactly one copy."
  }
  assert {
    condition     = alltrue([for c in google_cloud_run_v2_service.site.template[0].containers : !c.resources[0].cpu_idle])
    error_message = "Work after an answer needs the processor to stay on."
  }
  assert {
    condition     = length(google_secret_manager_secret.backend) == 1
    error_message = "Without a model there must be no empty AI key secret."
  }
}

run "documents_is_sealed" {
  command = apply
  assert {
    condition     = google_cloud_run_v2_service.documents.ingress == "INGRESS_TRAFFIC_INTERNAL_ONLY"
    error_message = "The documents service must not be public."
  }
  assert {
    condition     = google_cloud_run_v2_service.documents.template[0].vpc_access[0].egress == "ALL_TRAFFIC" && google_cloud_run_v2_service.documents.template[0].vpc_access[0].network_interfaces[0].tags[0] == tolist(google_compute_firewall.sealed.target_tags)[0]
    error_message = "All its traffic must go where the firewall blocks it."
  }
  assert {
    condition     = google_cloud_run_v2_service.documents.template[0].execution_environment == "EXECUTION_ENVIRONMENT_GEN2" && google_cloud_run_v2_service.documents.template[0].containers[0].startup_probe[0].http_get[0].path == "/health"
    error_message = "It must refuse to start when LaTeX can't be confined."
  }
  assert {
    condition     = length(google_cloud_run_v2_service.documents.template[0].containers[0].env) == 0
    error_message = "It must be given no settings or secrets."
  }
}

run "with_ai" {
  command = apply
  variables {
    ai_model   = "some/model"
    ai_api_key = "key"
  }
  assert {
    condition     = contains(keys(google_secret_manager_secret_version.backend), "AI_API_KEY")
    error_message = "The AI key must be stored as a secret."
  }
}

run "model_without_key" {
  command = plan
  variables {
    ai_model = "some/model"
  }
  expect_failures = [var.ai_model]
}
