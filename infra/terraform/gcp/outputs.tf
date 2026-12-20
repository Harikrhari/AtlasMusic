output "landing_bucket" { value = google_storage_bucket.landing.name }
output "bigquery_table" { value = "${var.project_id}.${google_bigquery_dataset.analytics.dataset_id}.${google_bigquery_table.play_events.table_id}" }
