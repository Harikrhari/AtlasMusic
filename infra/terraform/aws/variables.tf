variable "region" {
  type    = string
  default = "us-east-1"
}
variable "env" {
  type    = string
  default = "dev"
}
variable "suffix" { type = string }
variable "azure_tenant_id" { type = string }
variable "azure_api_principal_id" {
  description = "Object (principal) id of the API's user-assigned managed identity, from the Azure outputs"
  type        = string
}
variable "token_audience" {
  description = "Audience the API requests when it gets an Entra token for AWS"
  type        = string
  default     = "api://AzureADTokenExchange"
}
variable "bedrock_model_arns" {
  description = "Foundation model or inference profile ARNs the API may call"
  type        = list(string)
}
