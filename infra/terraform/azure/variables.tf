variable "subscription_id" { type = string }
variable "env" {
  type    = string
  default = "dev"
}
variable "location" {
  type    = string
  default = "eastus2"
}
variable "secondary_location" {
  type    = string
  default = "centralus"
}
variable "swa_location" {
  type    = string
  default = "eastus2"
}
variable "suffix" {
  description = "Short unique suffix for globally unique names"
  type        = string
}
variable "owner_tag" {
  type    = string
  default = "platform-team"
}
variable "acr_login_server" { type = string }
variable "acr_id" {
  description = "Resource ID of the Azure Container Registry"
  type        = string
}
variable "api_image_tag" {
  type    = string
  default = "latest"
}
variable "api_min_replicas" {
  type    = number
  default = 1
}
variable "api_max_replicas" {
  type    = number
  default = 10
}
variable "cosmos_max_ru" {
  type    = number
  default = 4000
}
variable "aws_region" {
  type    = string
  default = "us-east-1"
}
variable "aws_bedrock_role_arn" {
  description = "Output of infra/terraform/aws (bedrock_role_arn)"
  type        = string
}
