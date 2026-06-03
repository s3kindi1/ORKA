# Memorystore for Redis — sessions, rate limits, Celery broker. Private to the VPC.

resource "google_redis_instance" "cache" {
  name               = "orka-${var.environment}-redis"
  tier               = var.environment == "production" ? "STANDARD_HA" : "BASIC"
  memory_size_gb     = 1
  region             = var.region
  authorized_network = google_compute_network.vpc.id
  connect_mode       = "PRIVATE_SERVICE_ACCESS"
  redis_version      = "REDIS_7_0"

  depends_on = [
    google_service_networking_connection.private_vpc_connection,
    google_project_service.enabled,
  ]
}

# REDIS_URL secret pointing at the private Memorystore endpoint.
resource "google_secret_manager_secret" "redis_url" {
  secret_id = "orka-${var.environment}-redis-url"
  replication {
    auto {}
  }
  depends_on = [google_project_service.enabled]
}

resource "google_secret_manager_secret_version" "redis_url" {
  secret = google_secret_manager_secret.redis_url.id
  secret_data = format(
    "redis://%s:%d/0",
    google_redis_instance.cache.host,
    google_redis_instance.cache.port,
  )
}
