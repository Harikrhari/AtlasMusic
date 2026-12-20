# Ondine: multicloud music streaming reference solution

Created by Harikrishnan Rajaram.

Ondine is a reference design and working sample for a music streaming and discovery service.
It is delivered as solution consulting: the architecture and code are shared here, and your team
implements and runs it, following the step-by-step implementation guide.

All artists, albums and songs in the sample catalog are fictional. Demo audio is generated in the
browser with the Web Audio API. Every ID, name and value in config files is a dummy placeholder.

## What's here

| Folder | What it is |
|---|---|
| `web/` | The web client: browse, search, playlists, liked songs, player bar, AI mix. Plain HTML, CSS and JavaScript, no build step. Opens straight from disk or any static host. |
| `api/` | Node.js 22 API (Express): catalog, search, playlists, play events, AI recommendations. Memory mode for local runs, Cosmos DB and Event Hubs in Azure, Claude on Amazon Bedrock for AI mix. |
| `jobs/transcode/` | Container job that turns audio masters into HLS renditions with ffmpeg. |
| `infra/terraform/azure` | Primary platform: Front Door Premium + WAF, Static Web Apps, Container Apps, Cosmos DB, private Blob Storage for audio, ADLS for event capture, Event Hubs, Key Vault, Log Analytics, App Insights. |
| `infra/terraform/aws` | Claude on Amazon Bedrock access through OIDC federation from the Azure managed identity, plus an S3 backup bucket for audio masters. |
| `infra/terraform/gcp` | Listening analytics: GCS landing bucket, Storage Transfer Service from Azure, BigQuery dataset and hourly load. |
| `analytics/` | BigQuery table schema and starter queries. |
| `.github/workflows/` | CI/CD with GitHub OIDC to Azure: tests, Terraform validate, image build in ACR, Container Apps rollout, static site deploy. |
| `docs/architecture.md` | Architecture summary and design decisions. |
| `docs/MelodyAtlas_Architecture_and_Deployment.pptx` | MelodyAtlas architecture and deployment deck (a separate music discovery build). |
| `docs/MelodyAtlas_Solution_and_Deployment_Guide.docx` | MelodyAtlas solution and deployment guide (a separate music discovery build). |

## Run it locally

```bash
# 1. Web client only: open web/index.html in a browser, or serve the folder
npx --yes http-server web -p 5173

# 2. API in memory mode (uses the same sample catalog)
cd api
cp .env.example .env      # defaults: CATALOG_MODE=memory, RECOMMENDER=local
npm install
npm test
npm start                 # http://localhost:8080/healthz
```

Try the API:

```bash
curl "localhost:8080/api/search?q=harbor"
curl -X POST localhost:8080/api/recommendations -H "content-type: application/json" \
  -d '{"moods":["calm"],"energy":30}'
```

## Deploy order

1. `infra/terraform/azure` (gives the API identity's principal id)
2. `infra/terraform/aws` (needs that principal id; gives the Bedrock role ARN)
3. Re-apply Azure with `aws_bedrock_role_arn` set
4. `infra/terraform/gcp` (needs the Azure events storage account name and a read-only SAS)
5. Push to `main` to run the GitHub workflow

The implementation guide walks through each step, the checks after it, and how to roll back.

## Notes

- The web client runs fully offline (`API_BASE = null` in `web/app.js`). Point it at your API to go live.
- AI mix calls Claude on Bedrock with a short candidate list and structured output, and falls back to
  the local ranking on any error or refusal, so the feature never goes dark.
- Terraform here was written against provider versions pinned in each `main.tf`. Run `terraform validate`
  and `terraform plan` in your own subscription before applying.
