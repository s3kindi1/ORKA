output "api_url" {
  description = "Public URL of the API service"
  value       = google_cloud_run_v2_service.api.uri
}

output "web_url" {
  description = "Public URL of the web app"
  value       = google_cloud_run_v2_service.web.uri
}

output "sql_instance_connection_name" {
  description = "Cloud SQL instance connection name"
  value       = google_sql_database_instance.postgres.connection_name
}

output "sql_private_ip" {
  description = "Cloud SQL private IP"
  value       = google_sql_database_instance.postgres.private_ip_address
}

output "redis_host" {
  description = "Memorystore Redis host"
  value       = google_redis_instance.cache.host
}

output "assets_bucket" {
  description = "GCS assets/exports bucket"
  value       = google_storage_bucket.assets.name
}

output "artifact_registry" {
  description = "Docker image repository path"
  value       = "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.images.repository_id}"
}

output "manual_secrets_to_populate" {
  description = "Secret Manager IDs whose values you must set out-of-band before deploy"
  value       = [for s in google_secret_manager_secret.manual : s.secret_id]
}
