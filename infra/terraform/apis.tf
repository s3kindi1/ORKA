# Enable the GCP APIs the platform needs. Safe to re-apply.
locals {
  required_apis = [
    "run.googleapis.com",
    "sqladmin.googleapis.com",
    "secretmanager.googleapis.com",
    "storage.googleapis.com",
    "artifactregistry.googleapis.com",
    "compute.googleapis.com",       # private services access for Cloud SQL
    "servicenetworking.googleapis.com",
    "cloudscheduler.googleapis.com", # scheduled jobs (backups, report schedules)
  ]
}

resource "google_project_service" "enabled" {
  for_each = toset(local.required_apis)

  service            = each.value
  disable_on_destroy = false
}
