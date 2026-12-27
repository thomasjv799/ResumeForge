output "site_url" {
  value = local.site_url
}

output "ip_address" {
  description = "Point the domain's A record here, unless route53_zone_id did it."
  value       = aws_eip.server.public_ip
}

output "sign_in_redirect" {
  description = "Add this to the redirect addresses in Supabase."
  value       = "${local.site_url}/auth/callback"
}

output "claude_connector" {
  description = "The address to give Claude or another AI app."
  value       = "${local.site_url}/mcp"
}

output "open_a_shell" {
  value = "aws ssm start-session --region ${var.region} --target ${aws_instance.server.id}"
}
