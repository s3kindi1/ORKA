# GCS bucket for exports/assets. Private — access only via signed URLs (§4.2).

resource "google_storage_bucket" "assets" {
  name                        = "orka-${var.environment}-${var.project_id}-assets"
  location                    = var.region
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = false

  versioning {
    enabled = true
  }

  lifecycle_rule {
    condition {
      age = 30 # expire generated exports after 30 days
    }
    action {
      type = "Delete"
    }
  }

  depends_on = [google_project_service.enabled]
}

# Artifact Registry for container images built in CI.
resource "google_artifact_registry_repository" "images" {
  location      = var.region
  repository_id = "orka-${var.environment}"
  format        = "DOCKER"
  description   = "ORKA container images"
  depends_on    = [google_project_service.enabled]
}
