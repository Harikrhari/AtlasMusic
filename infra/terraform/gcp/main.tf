# Ondine on Google Cloud: listening analytics in BigQuery.
# Event Hubs Capture writes Avro files to Azure storage; Storage Transfer Service copies them
# to a GCS landing bucket every hour; a BigQuery Data Transfer job loads them into a partitioned table.
terraform {
  required_version = ">= 1.7"
  required_providers {
    google = { source = "hashicorp/google", version = "~> 6.12" }
  }
}
provider "google" {
  project = var.project_id
  region  = var.region
}

locals { name = "ondine-${var.env}" }

resource "google_project_service" "apis" {
  for_each           = toset(["bigquery.googleapis.com", "bigquerydatatransfer.googleapis.com", "storagetransfer.googleapis.com", "storage.googleapis.com"])
  service            = each.value
  disable_on_destroy = false
}

resource "google_storage_bucket" "landing" {
  name                        = "${local.name}-play-events-${var.suffix}"
  location                    = var.region
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  lifecycle_rule {
    condition { age = 30 }
    action { type = "Delete" }
  }
  labels = { app = "ondine", env = var.env }
}

resource "google_bigquery_dataset" "analytics" {
  dataset_id  = "ondine_${var.env}"
  location    = var.region
  description = "Ondine listening analytics"
  labels      = { app = "ondine", env = var.env }
}
resource "google_bigquery_table" "play_events" {
  dataset_id          = google_bigquery_dataset.analytics.dataset_id
  table_id            = "play_events"
  deletion_protection = true
  time_partitioning {
    type  = "DAY"
    field = "at"
  }
  clustering = ["track_id", "user_id"]
  schema     = file("${path.module}/../../../analytics/play_events.schema.json")
}

# ---------- Azure storage -> GCS (hourly) ----------
data "google_storage_transfer_project_service_account" "sts" {}
resource "google_storage_bucket_iam_member" "sts_writer" {
  bucket = google_storage_bucket.landing.name
  role   = "roles/storage.admin"
  member = "serviceAccount:${data.google_storage_transfer_project_service_account.sts.email}"
}
resource "google_storage_transfer_job" "from_azure" {
  description = "Ondine play events from Azure capture to GCS"
  transfer_spec {
    azure_blob_storage_data_source {
      storage_account = var.azure_storage_account
      container       = "play-events"
      azure_credentials { sas_token = var.azure_sas_token } # read+list SAS on the capture container; keep it in a secret store
    }
    gcs_data_sink { bucket_name = google_storage_bucket.landing.name }
    transfer_options { overwrite_objects_already_existing_in_sink = false }
  }
  schedule {
    schedule_start_date {
      year  = 2027
      month = 1
      day   = 1
    }
    repeat_interval = "3600s"
  }
  depends_on = [google_storage_bucket_iam_member.sts_writer]
}

# ---------- GCS -> BigQuery (hourly) ----------
resource "google_bigquery_data_transfer_config" "load" {
  display_name           = "ondine-${var.env}-load-play-events"
  location               = var.region
  data_source_id         = "google_cloud_storage"
  schedule               = "every 1 hours"
  destination_dataset_id = google_bigquery_dataset.analytics.dataset_id
  params = {
    destination_table_name_template = google_bigquery_table.play_events.table_id
    data_path_template              = "gs://${google_storage_bucket.landing.name}/**/*.avro"
    write_disposition               = "APPEND"
    file_format                     = "AVRO"
    delete_source_files             = "false"
  }
  depends_on = [google_project_service.apis]
}
