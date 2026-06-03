# Cloud Run services: api, web, worker. Secrets are injected from Secret
# Manager at runtime — never baked into images (CLAUDE.md §4.3).

locals {
  # env-var name -> Secret Manager secret_id, for api + worker.
  service_secret_env = {
    DATABASE_URL            = google_secret_manager_secret.database_url.secret_id
    REDIS_URL               = google_secret_manager_secret.redis_url.secret_id
    JWT_PRIVATE_KEY         = "orka-${var.environment}-jwt-private-key"
    JWT_PUBLIC_KEY          = "orka-${var.environment}-jwt-public-key"
    SECRET_KEY              = "orka-${var.environment}-app-secret-key"
    ANTHROPIC_API_KEY       = "orka-${var.environment}-anthropic-api-key"
    GOOGLE_CLIENT_ID        = "orka-${var.environment}-google-oauth-client-id"
    GOOGLE_CLIENT_SECRET    = "orka-${var.environment}-google-oauth-client-secret"
    MICROSOFT_CLIENT_ID     = "orka-${var.environment}-microsoft-oauth-client-id"
    MICROSOFT_CLIENT_SECRET = "orka-${var.environment}-microsoft-oauth-client-secret"
  }
}

# ── API ───────────────────────────────────────────────────────────────
resource "google_cloud_run_v2_service" "api" {
  name     = "orka-${var.environment}-api"
  location = var.region
  ingress  = "INGRESS_TRAFFIC_ALL" # public, but every endpoint is JWT-protected

  template {
    service_account = google_service_account.api.email

    scaling {
      min_instance_count = var.api_min_instances
      max_instance_count = var.api_max_instances
    }

    vpc_access {
      connector = google_vpc_access_connector.connector.id
      egress    = "PRIVATE_RANGES_ONLY"
    }

    containers {
      image = var.api_image
      ports {
        container_port = 8000
      }

      env {
        name  = "ENVIRONMENT"
        value = var.environment
      }
      env {
        name  = "APP_DOMAIN"
        value = var.app_domain
      }

      dynamic "env" {
        for_each = local.service_secret_env
        content {
          name = env.key
          value_source {
            secret_key_ref {
              secret  = env.value
              version = "latest"
            }
          }
        }
      }

      resources {
        limits = {
          cpu    = "1"
          memory = "1Gi"
        }
      }
    }
  }

  depends_on = [google_secret_manager_secret_iam_member.accessors]
}

resource "google_cloud_run_v2_service_iam_member" "api_public" {
  name     = google_cloud_run_v2_service.api.name
  location = var.region
  role     = "roles/run.invoker"
  member   = "allUsers"
}

# ── Web ───────────────────────────────────────────────────────────────
resource "google_cloud_run_v2_service" "web" {
  name     = "orka-${var.environment}-web"
  location = var.region
  ingress  = "INGRESS_TRAFFIC_ALL"

  template {
    service_account = google_service_account.web.email

    scaling {
      min_instance_count = 0
      max_instance_count = 5
    }

    containers {
      image = var.web_image
      ports {
        container_port = 3000
      }
      # Public API base URL — safe to expose (NEXT_PUBLIC_*). No secrets here.
      env {
        name  = "NEXT_PUBLIC_API_URL"
        value = google_cloud_run_v2_service.api.uri
      }
      resources {
        limits = {
          cpu    = "1"
          memory = "512Mi"
        }
      }
    }
  }
}

resource "google_cloud_run_v2_service_iam_member" "web_public" {
  name     = google_cloud_run_v2_service.web.name
  location = var.region
  role     = "roles/run.invoker"
  member   = "allUsers"
}

# ── Worker (Celery) ───────────────────────────────────────────────────
# NOTE: a Celery worker is a long-running consumer, not request-driven.
# It runs with min_instance_count = 1 and CPU always-allocated. Cloud Run
# still expects a listening port, so the worker image exposes a tiny health
# shim on 8080. (Alternative: migrate scheduled jobs to Cloud Run Jobs +
# Cloud Scheduler — see README.)
resource "google_cloud_run_v2_service" "worker" {
  name     = "orka-${var.environment}-worker"
  location = var.region
  ingress  = "INGRESS_TRAFFIC_INTERNAL_ONLY"

  template {
    service_account = google_service_account.worker.email

    scaling {
      min_instance_count = 1
      max_instance_count = 3
    }

    vpc_access {
      connector = google_vpc_access_connector.connector.id
      egress    = "PRIVATE_RANGES_ONLY"
    }

    containers {
      image = var.worker_image
      ports {
        container_port = 8080
      }

      env {
        name  = "ENVIRONMENT"
        value = var.environment
      }

      dynamic "env" {
        for_each = local.service_secret_env
        content {
          name = env.key
          value_source {
            secret_key_ref {
              secret  = env.value
              version = "latest"
            }
          }
        }
      }

      resources {
        limits = {
          cpu    = "1"
          memory = "1Gi"
        }
        cpu_idle = false # always-allocated CPU for the background consumer
      }
    }
  }

  depends_on = [google_secret_manager_secret_iam_member.accessors]
}
