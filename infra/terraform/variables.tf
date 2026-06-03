variable "project_id" {
  description = "GCP project ID"
  type        = string
}

variable "region" {
  description = "Primary region for Cloud Run, Cloud SQL, GCS"
  type        = string
  default     = "europe-west1"
}

variable "environment" {
  description = "Deployment environment (staging | production)"
  type        = string
  default     = "staging"

  validation {
    condition     = contains(["staging", "production"], var.environment)
    error_message = "environment must be 'staging' or 'production'."
  }
}

variable "db_tier" {
  description = "Cloud SQL machine tier"
  type        = string
  default     = "db-custom-1-3840" # 1 vCPU / 3.75 GB — bump for production
}

variable "db_deletion_protection" {
  description = "Prevent accidental Cloud SQL instance deletion"
  type        = bool
  default     = true
}

variable "api_image" {
  description = "Fully-qualified API container image (Artifact Registry)"
  type        = string
  default     = "" # set by CI at deploy time
}

variable "web_image" {
  description = "Fully-qualified web container image"
  type        = string
  default     = ""
}

variable "worker_image" {
  description = "Fully-qualified worker container image"
  type        = string
  default     = ""
}

variable "app_domain" {
  description = "Public base URL of the web app (for CORS / links)"
  type        = string
  default     = "https://app.example.com"
}

# Min/max instances per service — keep min=0 on staging to save cost.
variable "api_min_instances" {
  type    = number
  default = 0
}
variable "api_max_instances" {
  type    = number
  default = 10
}
