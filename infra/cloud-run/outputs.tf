output "site_url" {
  value = local.site_url
}

output "sign_in_redirect" {
  description = "Add this to the redirect addresses in Supabase."
  value       = "${local.site_url}/auth/callback"
}

output "claude_connector" {
  description = "The address to give Claude or another AI app."
  value       = "${local.site_url}/mcp"
}
