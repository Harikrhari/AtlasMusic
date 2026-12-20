# Ondine on Azure (primary cloud): web, API, catalog, audio delivery, play events.
# All names and IDs are dummy values. Review sizing and network rules before applying.
terraform {
  required_version = ">= 1.7"
  required_providers {
    azurerm = { source = "hashicorp/azurerm", version = "~> 4.10" }
  }
}
provider "azurerm" {
  features {}
  subscription_id = var.subscription_id
}

locals {
  name = "ondine-${var.env}"
  tags = { app = "ondine", env = var.env, owner = var.owner_tag }
}

resource "azurerm_resource_group" "rg" {
  name     = "rg-${local.name}"
  location = var.location
  tags     = local.tags
}

# ---------- observability ----------
resource "azurerm_log_analytics_workspace" "law" {
  name                = "law-${local.name}"
  resource_group_name = azurerm_resource_group.rg.name
  location            = var.location
  sku                 = "PerGB2018"
  retention_in_days   = 30
  tags                = local.tags
}
resource "azurerm_application_insights" "ai" {
  name                = "appi-${local.name}"
  resource_group_name = azurerm_resource_group.rg.name
  location            = var.location
  workspace_id        = azurerm_log_analytics_workspace.law.id
  application_type    = "web"
  tags                = local.tags
}

# ---------- identity and secrets ----------
resource "azurerm_user_assigned_identity" "api" {
  name                = "id-${local.name}-api"
  resource_group_name = azurerm_resource_group.rg.name
  location            = var.location
  tags                = local.tags
}
data "azurerm_client_config" "me" {}
resource "azurerm_key_vault" "kv" {
  name                       = "kv-${replace(local.name, "-", "")}${var.suffix}"
  resource_group_name        = azurerm_resource_group.rg.name
  location                   = var.location
  tenant_id                  = data.azurerm_client_config.me.tenant_id
  sku_name                   = "standard"
  rbac_authorization_enabled = true
  purge_protection_enabled   = true
  tags                       = local.tags
}

# ---------- storage: audio (HLS) and web ----------
resource "azurerm_storage_account" "media" {
  name                            = "st${replace(local.name, "-", "")}media${var.suffix}"
  resource_group_name             = azurerm_resource_group.rg.name
  location                        = var.location
  account_tier                    = "Standard"
  account_replication_type        = "ZRS"
  min_tls_version                 = "TLS1_2"
  shared_access_key_enabled       = false
  # Audio is readable only through Front Door's private endpoint: public network access is off,
  # and the audio container allows anonymous reads on that private path.
  allow_nested_items_to_be_public = true
  public_network_access_enabled   = false
  tags                            = local.tags
}
# Separate account for event capture, reached by Storage Transfer Service with a read-only SAS.
resource "azurerm_storage_account" "events" {
  name                            = "st${replace(local.name, "-", "")}evt${var.suffix}"
  resource_group_name             = azurerm_resource_group.rg.name
  location                        = var.location
  account_tier                    = "Standard"
  account_replication_type        = "ZRS"
  allow_nested_items_to_be_public = false
  min_tls_version                 = "TLS1_2"
  is_hns_enabled                  = true # ADLS Gen2
  tags                            = local.tags
}
resource "azurerm_storage_container" "audio" {
  name                  = "audio"
  storage_account_id    = azurerm_storage_account.media.id
  container_access_type = "blob"
}
resource "azurerm_storage_container" "masters" {
  name                  = "masters"
  storage_account_id    = azurerm_storage_account.media.id
  container_access_type = "private"
}
resource "azurerm_storage_container" "capture" {
  name                  = "play-events"
  storage_account_id    = azurerm_storage_account.events.id
  container_access_type = "private"
}

resource "azurerm_static_web_app" "web" {
  name                = "swa-${local.name}"
  resource_group_name = azurerm_resource_group.rg.name
  location            = var.swa_location
  sku_tier            = "Standard"
  sku_size            = "Standard"
  tags                = local.tags
}

# ---------- catalog: Cosmos DB for NoSQL ----------
resource "azurerm_cosmosdb_account" "cosmos" {
  name                          = "cosmos-${local.name}${var.suffix}"
  resource_group_name           = azurerm_resource_group.rg.name
  location                      = var.location
  offer_type                    = "Standard"
  kind                          = "GlobalDocumentDB"
  local_authentication_disabled = true # Entra ID only
  consistency_policy { consistency_level = "Session" }
  geo_location {
    location          = var.location
    failover_priority = 0
    zone_redundant    = true
  }
  geo_location {
    location          = var.secondary_location
    failover_priority = 1
  }
  tags = local.tags
}
resource "azurerm_cosmosdb_sql_database" "db" {
  name                = "ondine"
  resource_group_name = azurerm_resource_group.rg.name
  account_name        = azurerm_cosmosdb_account.cosmos.name
  autoscale_settings { max_throughput = var.cosmos_max_ru }
}
locals {
  containers = { tracks = "/genre", albums = "/artistId", artists = "/id", playlists = "/userId" }
}
resource "azurerm_cosmosdb_sql_container" "c" {
  for_each            = local.containers
  name                = each.key
  resource_group_name = azurerm_resource_group.rg.name
  account_name        = azurerm_cosmosdb_account.cosmos.name
  database_name       = azurerm_cosmosdb_sql_database.db.name
  partition_key_paths = [each.value]
}
# Built-in "Cosmos DB Built-in Data Contributor" role for the API identity
resource "azurerm_cosmosdb_sql_role_assignment" "api" {
  resource_group_name = azurerm_resource_group.rg.name
  account_name        = azurerm_cosmosdb_account.cosmos.name
  role_definition_id  = "${azurerm_cosmosdb_account.cosmos.id}/sqlRoleDefinitions/00000000-0000-0000-0000-000000000002"
  principal_id        = azurerm_user_assigned_identity.api.principal_id
  scope               = azurerm_cosmosdb_account.cosmos.id
}

# ---------- play events: Event Hubs with Capture to ADLS ----------
resource "azurerm_eventhub_namespace" "evh" {
  name                = "evh-${local.name}${var.suffix}"
  resource_group_name = azurerm_resource_group.rg.name
  location            = var.location
  sku                 = "Standard"
  capacity            = 1
  local_authentication_enabled = false
  tags                = local.tags
}
resource "azurerm_eventhub" "play" {
  name              = "play-events"
  namespace_id      = azurerm_eventhub_namespace.evh.id
  partition_count   = 4
  message_retention = 3
  capture_description {
    enabled             = true
    encoding            = "Avro"
    interval_in_seconds = 300
    skip_empty_archives = true
    destination {
      name                = "EventHubArchive.AzureBlockBlob"
      archive_name_format = "{Namespace}/{EventHub}/{PartitionId}/{Year}/{Month}/{Day}/{Hour}/{Minute}/{Second}"
      blob_container_name = azurerm_storage_container.capture.name
      storage_account_id  = azurerm_storage_account.events.id
    }
  }
}
resource "azurerm_role_assignment" "api_evh_send" {
  scope                = azurerm_eventhub.play.id
  role_definition_name = "Azure Event Hubs Data Sender"
  principal_id         = azurerm_user_assigned_identity.api.principal_id
}

# ---------- API: Container Apps ----------
resource "azurerm_container_app_environment" "cae" {
  name                       = "cae-${local.name}"
  resource_group_name        = azurerm_resource_group.rg.name
  location                   = var.location
  log_analytics_workspace_id = azurerm_log_analytics_workspace.law.id
  tags                       = local.tags
}
resource "azurerm_container_app" "api" {
  name                         = "ca-${local.name}-api"
  resource_group_name          = azurerm_resource_group.rg.name
  container_app_environment_id = azurerm_container_app_environment.cae.id
  revision_mode                = "Single"
  identity {
    type         = "UserAssigned"
    identity_ids = [azurerm_user_assigned_identity.api.id]
  }
  registry {
    server   = var.acr_login_server
    identity = azurerm_user_assigned_identity.api.id
  }
  ingress {
    external_enabled = true
    target_port      = 8080
    traffic_weight {
      latest_revision = true
      percentage      = 100
    }
  }
  template {
    min_replicas = var.api_min_replicas
    max_replicas = var.api_max_replicas
    container {
      name   = "api"
      image  = "${var.acr_login_server}/ondine-api:${var.api_image_tag}"
      cpu    = 0.5
      memory = "1Gi"
      env {
        name  = "CATALOG_MODE"
        value = "cosmos"
      }
      env {
        name  = "COSMOS_ENDPOINT"
        value = azurerm_cosmosdb_account.cosmos.endpoint
      }
      env {
        name  = "EVENTHUB_FQDN"
        value = "${azurerm_eventhub_namespace.evh.name}.servicebus.windows.net"
      }
      env {
        name  = "EVENTHUB_NAME"
        value = azurerm_eventhub.play.name
      }
      env {
        name  = "AZURE_CLIENT_ID"
        value = azurerm_user_assigned_identity.api.client_id
      }
      env {
        name  = "RECOMMENDER"
        value = "bedrock"
      }
      env {
        name  = "AWS_REGION"
        value = var.aws_region
      }
      env {
        name  = "AWS_ROLE_ARN"
        value = var.aws_bedrock_role_arn
      }
      env {
        name  = "CDN_BASE"
        value = "https://${azurerm_cdn_frontdoor_endpoint.fd.host_name}"
      }
      env {
        name  = "APPLICATIONINSIGHTS_CONNECTION_STRING"
        value = azurerm_application_insights.ai.connection_string
      }
      liveness_probe {
        transport = "HTTP"
        port      = 8080
        path      = "/healthz"
      }
    }
    http_scale_rule {
      name                = "http"
      concurrent_requests = "50"
    }
  }
  tags = local.tags
}

# ---------- edge: Front Door Premium with WAF ----------
resource "azurerm_cdn_frontdoor_profile" "fd" {
  name                = "afd-${local.name}"
  resource_group_name = azurerm_resource_group.rg.name
  sku_name            = "Premium_AzureFrontDoor"
  tags                = local.tags
}
resource "azurerm_cdn_frontdoor_endpoint" "fd" {
  name                     = "ondine-${var.env}${var.suffix}"
  cdn_frontdoor_profile_id = azurerm_cdn_frontdoor_profile.fd.id
}
resource "azurerm_cdn_frontdoor_origin_group" "og" {
  for_each                 = toset(["web", "api", "audio"])
  name                     = "og-${each.key}"
  cdn_frontdoor_profile_id = azurerm_cdn_frontdoor_profile.fd.id
  load_balancing {}
  health_probe {
    protocol            = "Https"
    interval_in_seconds = 60
    path                = each.key == "api" ? "/healthz" : "/"
    request_type        = "HEAD"
  }
}
resource "azurerm_cdn_frontdoor_origin" "web" {
  name                           = "web"
  cdn_frontdoor_origin_group_id  = azurerm_cdn_frontdoor_origin_group.og["web"].id
  host_name                      = azurerm_static_web_app.web.default_host_name
  origin_host_header             = azurerm_static_web_app.web.default_host_name
  certificate_name_check_enabled = true
}
resource "azurerm_cdn_frontdoor_origin" "api" {
  name                           = "api"
  cdn_frontdoor_origin_group_id  = azurerm_cdn_frontdoor_origin_group.og["api"].id
  host_name                      = azurerm_container_app.api.ingress[0].fqdn
  origin_host_header             = azurerm_container_app.api.ingress[0].fqdn
  certificate_name_check_enabled = true
}
resource "azurerm_cdn_frontdoor_origin" "audio" {
  name                           = "audio"
  cdn_frontdoor_origin_group_id  = azurerm_cdn_frontdoor_origin_group.og["audio"].id
  host_name                      = azurerm_storage_account.media.primary_blob_host
  origin_host_header             = azurerm_storage_account.media.primary_blob_host
  certificate_name_check_enabled = true
  # Private Link to blob storage keeps the audio container off the public internet
  private_link {
    request_message        = "Front Door to Ondine audio"
    target_type            = "blob"
    location               = var.location
    private_link_target_id = azurerm_storage_account.media.id
  }
}
resource "azurerm_cdn_frontdoor_route" "r" {
  for_each                      = { web = ["/*"], api = ["/api/*", "/healthz"], audio = ["/audio/*"] }
  name                          = "route-${each.key}"
  cdn_frontdoor_endpoint_id     = azurerm_cdn_frontdoor_endpoint.fd.id
  cdn_frontdoor_origin_group_id = azurerm_cdn_frontdoor_origin_group.og[each.key].id
  cdn_frontdoor_origin_ids      = [{ web = azurerm_cdn_frontdoor_origin.web.id, api = azurerm_cdn_frontdoor_origin.api.id, audio = azurerm_cdn_frontdoor_origin.audio.id }[each.key]]
  patterns_to_match             = each.value
  supported_protocols           = ["Https"]
  https_redirect_enabled        = false
  forwarding_protocol           = "HttpsOnly"
  link_to_default_domain        = true
  dynamic "cache" {
    for_each = each.key == "audio" ? [1] : []
    content {
      query_string_caching_behavior = "IgnoreQueryString"
      compression_enabled           = false
    }
  }
}
resource "azurerm_cdn_frontdoor_firewall_policy" "waf" {
  name                = "waf${replace(local.name, "-", "")}"
  resource_group_name = azurerm_resource_group.rg.name
  sku_name            = "Premium_AzureFrontDoor"
  mode                = "Prevention"
  managed_rule {
    type    = "Microsoft_DefaultRuleSet"
    version = "2.1"
    action  = "Block"
  }
  managed_rule {
    type    = "Microsoft_BotManagerRuleSet"
    version = "1.1"
    action  = "Block"
  }
}
resource "azurerm_cdn_frontdoor_security_policy" "sp" {
  name                     = "sp-${local.name}"
  cdn_frontdoor_profile_id = azurerm_cdn_frontdoor_profile.fd.id
  security_policies {
    firewall {
      cdn_frontdoor_firewall_policy_id = azurerm_cdn_frontdoor_firewall_policy.waf.id
      association {
        domain { cdn_frontdoor_domain_id = azurerm_cdn_frontdoor_endpoint.fd.id }
        patterns_to_match = ["/*"]
      }
    }
  }
}

# ---------- registry pull and media access ----------
resource "azurerm_role_assignment" "api_acr_pull" {
  scope                = var.acr_id
  role_definition_name = "AcrPull"
  principal_id         = azurerm_user_assigned_identity.api.principal_id
}
# Approve the Front Door private endpoint on the media account after the first apply
# (Storage account > Networking > Private endpoint connections), then audio routes start serving.
