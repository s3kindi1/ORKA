# Per-service service accounts with least-privilege grants.

resource "google_service_account" "api" {
  account_id   = "orka-${var.environment}-api"
  display_name = "ORKA API (${var.environment})"
}

resource "google_service_account" "worker" {
  account_id   = "orka-${var.environment}-worker"
  display_name = "ORKA Worker (${var.environment})"
}

resource "google_service_account" "web" {
  account_id   = "orka-${var.environment}-web"
  display_name = "ORKA Web (${var.environment})"
}

# API + worker may connect to Cloud SQL.
resource "google_project_iam_member" "cloudsql_client" {
  for_each = toset([
    "serviceAccount:${google_service_account.api.email}",
    "serviceAccount:${google_service_account.worker.email}",
  ])
  project = var.project_id
  role    = "roles/cloudsql.client"
  member  = each.value
}

# API + worker read/write the assets bucket (signed-URL generation).
resource "google_storage_bucket_iam_member" "assets_rw" {
  for_each = toset([
    "serviceAccount:${google_service_account.api.email}",
    "serviceAccount:${google_service_account.worker.email}",
  ])
  bucket = google_storage_bucket.assets.name
  role   = "roles/storage.objectAdmin"
  member = each.value
}

# Secret access is granted PER-SECRET to API + worker only (web gets none).
locals {
  all_secret_ids = concat(
    [for s in google_secret_manager_secret.manual : s.secret_id],
    [
      google_secret_manager_secret.db_password.secret_id,
      google_secret_manager_secret.database_url.secret_id,
      google_secret_manager_secret.redis_url.secret_id,
    ],
  )
  secret_accessors = [
    "serviceAccount:${google_service_account.api.email}",
    "serviceAccount:${google_service_account.worker.email}",
  ]
  # Flatten (secret × accessor) into binding keys.
  secret_bindings = {
    for pair in setproduct(local.all_secret_ids, local.secret_accessors) :
    "${pair[0]}__${pair[1]}" => { secret_id = pair[0], member = pair[1] }
  }
}

resource "google_secret_manager_secret_iam_member" "accessors" {
  for_each  = local.secret_bindings
  secret_id = each.value.secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = each.value.member
}
