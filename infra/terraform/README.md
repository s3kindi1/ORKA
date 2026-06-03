# ORKA Infrastructure (Terraform)

Infrastructure-as-code for deploying ORKA to Google Cloud Run + Cloud SQL.

> ⚠️ **Not yet validated/applied.** Authored without a local `terraform`/`gcloud`.
> Run `terraform fmt && terraform validate && terraform plan` and review the plan
> before any `apply`. **Deploys are human-triggered only** (CLAUDE.md §1.2).

## What it provisions

| File | Resources |
|---|---|
| `apis.tf` | Enables required GCP APIs |
| `network.tf` | VPC, subnet, private services access, Serverless VPC connector |
| `sql.tf` | Cloud SQL Postgres 16 — **private IP only**, automated backups + PITR |
| `redis.tf` | Memorystore Redis (sessions, rate limits, Celery broker) |
| `secrets.tf` | Secret Manager containers; manages DB password + `DATABASE_URL` |
| `storage.tf` | Private GCS bucket (signed-URL access) + Artifact Registry |
| `iam.tf` | Per-service service accounts, least-privilege grants (secret access **per-secret**) |
| `cloud_run.tf` | `api`, `web`, `worker` services; secrets injected at runtime |
| `outputs.tf` | Service URLs, SQL/Redis endpoints, bucket, secrets to populate |

## Security posture

- Cloud SQL and Redis have **no public IP** — reachable only via the VPC connector.
- **No secret values live in this repo.** Terraform creates secret *containers*; the
  DB password is generated (`random_password`); all human secrets (JWT keys, Anthropic
  key, OAuth creds) are added **out-of-band** — see `outputs.manual_secrets_to_populate`.
- GCS bucket: uniform access, public access **enforced-off**; exports via signed URLs.
- Web service receives only `NEXT_PUBLIC_API_URL` — never a secret.
- Secret access granted **per-secret** to the api/worker service accounts; web gets none.

## First-time setup

```bash
# 1. Create a GCS bucket for Terraform state, then:
terraform init -backend-config="bucket=YOUR_TF_STATE_BUCKET"

# 2. Configure non-secret vars
cp terraform.tfvars.example terraform.tfvars   # edit project_id, region, environment

# 3. Review — never skip the plan
terraform plan

# 4. Apply (human-confirmed)
terraform apply

# 5. Populate the manual secrets (one-time), e.g.:
gcloud secrets versions add orka-staging-jwt-private-key --data-file=private.pem
gcloud secrets versions add orka-staging-anthropic-api-key --data-file=- <<< "$KEY"
# ...repeat for every id in `terraform output manual_secrets_to_populate`

# 6. Run migrations against Cloud SQL (e.g. via a one-off Cloud Run Job or proxy),
#    then deploy images through CI (see .github/workflows).
```

## Notes / follow-ups

- **Worker**: runs as an always-on Cloud Run service (min 1, CPU always-allocated)
  with a health-shim port. For purely scheduled work, consider Cloud Run **Jobs** +
  Cloud Scheduler instead of a standing worker.
- **Migrations**: run `alembic upgrade head` as a one-off job before routing traffic.
- **DR**: Cloud SQL PITR (7-day log retention) + 30 daily backups are enabled;
  rehearse `scripts/test-restore.sh` against a restored clone periodically.
- **Custom domain**: map via `google_cloud_run_domain_mapping` once DNS is ready.
