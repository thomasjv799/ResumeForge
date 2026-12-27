# Lets the site reach the documents service privately, and stops the documents service from reaching anything.

locals {
  sealed_tag = "${var.name}-sealed"
}

resource "google_compute_network" "this" {
  name                    = var.name
  auto_create_subnetworks = false
  depends_on              = [google_project_service.needed]
}

resource "google_compute_subnetwork" "site" {
  name                     = "${var.name}-site"
  network                  = google_compute_network.this.id
  region                   = var.region
  ip_cidr_range            = "10.20.0.0/26"
  private_ip_google_access = true
}

resource "google_compute_subnetwork" "documents" {
  name                     = "${var.name}-documents"
  network                  = google_compute_network.this.id
  region                   = var.region
  ip_cidr_range            = "10.20.0.64/26"
  private_ip_google_access = false
}

# There's no NAT either, so this is the second of two locks.
resource "google_compute_firewall" "sealed" {
  name               = local.sealed_tag
  network            = google_compute_network.this.id
  direction          = "EGRESS"
  destination_ranges = ["0.0.0.0/0"]
  target_tags        = [local.sealed_tag]
  deny {
    protocol = "all"
  }
}

# Sends run.app names through the network, which is what makes the site's calls count as internal.
resource "google_dns_managed_zone" "run_app" {
  name       = "${var.name}-run-app"
  dns_name   = "run.app."
  visibility = "private"
  private_visibility_config {
    networks {
      network_url = google_compute_network.this.id
    }
  }
  depends_on = [google_project_service.needed]
}

resource "google_dns_record_set" "run_app" {
  managed_zone = google_dns_managed_zone.run_app.name
  name         = "run.app."
  type         = "A"
  ttl          = 300
  rrdatas      = ["199.36.153.8", "199.36.153.9", "199.36.153.10", "199.36.153.11"] # private.googleapis.com
}

resource "google_dns_record_set" "run_app_names" {
  managed_zone = google_dns_managed_zone.run_app.name
  name         = "*.run.app."
  type         = "CNAME"
  ttl          = 300
  rrdatas      = ["run.app."]
}
