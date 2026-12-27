# terraform test: checks the plan without Docker and creates nothing.

mock_provider "docker" {}

run "trial" {
  command = plan
  assert {
    condition     = contains(docker_container.web.env, "AUTH_MODE=local") && [for p in docker_container.caddy.ports : p.ip] == ["127.0.0.1"]
    error_message = "A trial signs in locally and is only reachable from this computer."
  }
  assert {
    condition     = docker_network.sealed.internal && [for n in docker_container.documents.networks_advanced : n.aliases] == [toset(["documents"])] && docker_container.documents.read_only && length(docker_container.documents.ports) == 0
    error_message = "The documents service must stay sealed off."
  }
}

run "public" {
  command = plan
  variables {
    site_url                 = "https://resume.example.com"
    supabase_url             = "https://test.supabase.co"
    supabase_publishable_key = "public"
    database_url             = "postgresql://user:pass@example.com/postgres"
  }
  assert {
    condition     = contains(docker_container.web.env, "AUTH_MODE=supabase") && contains(docker_container.caddy.env, "SITE_ADDRESS=http://resume.example.com:8080")
    error_message = "A public site signs in with Supabase and answers to its own name."
  }
  assert {
    condition     = length(docker_container.db) == 0 && length(docker_volume.data) == 0
    error_message = "With its own database_url there must be no second database."
  }
}

run "public_without_sign_in" {
  command = plan
  variables {
    site_url = "https://resume.example.com"
  }
  expect_failures = [var.supabase_url]
}
