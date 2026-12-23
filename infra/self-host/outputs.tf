output "site_url" {
  value = var.site_url
}

output "claude_connector" {
  description = "The address to give Claude or another AI app."
  value       = "${var.site_url}/mcp"
}
