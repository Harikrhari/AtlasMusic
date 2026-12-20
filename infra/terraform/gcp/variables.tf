variable "project_id" { type = string }
variable "region" {
  type    = string
  default = "us-east1"
}
variable "env" {
  type    = string
  default = "dev"
}
variable "suffix" { type = string }
variable "azure_storage_account" {
  description = "Name of the Azure events storage account (Azure output events_storage_account)"
  type        = string
}
variable "azure_sas_token" {
  type      = string
  sensitive = true
}
