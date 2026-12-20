output "frontdoor_host" { value = azurerm_cdn_frontdoor_endpoint.fd.host_name }
output "api_fqdn" { value = azurerm_container_app.api.ingress[0].fqdn }
output "api_identity_client_id" { value = azurerm_user_assigned_identity.api.client_id }
output "api_identity_principal_id" { value = azurerm_user_assigned_identity.api.principal_id }
output "static_web_app_name" { value = azurerm_static_web_app.web.name }
output "media_storage_account" { value = azurerm_storage_account.media.name }
output "events_storage_account" { value = azurerm_storage_account.events.name }
output "cosmos_endpoint" { value = azurerm_cosmosdb_account.cosmos.endpoint }
