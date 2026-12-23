# One server running the same containers as compose.yaml. The backend has to run as exactly one copy, and confining LaTeX
# needs a recent Linux kernel, so a server with a known kernel fits better than Lambda or Fargate. Nothing is kept on it:
# all data is in Supabase.

locals {
  site_url         = "https://${var.domain}"
  secret_names     = toset(concat(["DATABASE_URL"], var.ai_model == "" ? [] : ["AI_API_KEY"]))
  parameter_prefix = "/${var.name}"

  settings = {
    IMAGE_PREFIX             = var.image_prefix
    IMAGE_TAG                = var.image_tag
    DOMAIN                   = var.domain
    SUPABASE_URL             = var.supabase_url
    SUPABASE_PUBLISHABLE_KEY = var.supabase_publishable_key
    AI_MODEL                 = var.ai_model
    AI_CHECK_MODEL           = var.ai_check_model
    DAILY_TAILORINGS         = var.daily_tailorings
    DAILY_MESSAGES           = var.daily_messages
    MONTHLY_AI_BUDGET_USD    = var.monthly_ai_budget_usd
  }
}

# --- Secrets

resource "aws_ssm_parameter" "secret" {
  for_each         = local.secret_names
  name             = "${local.parameter_prefix}/${each.key}"
  type             = "SecureString"
  value_wo         = each.key == "DATABASE_URL" ? var.database_url : var.ai_api_key
  value_wo_version = var.secrets_version
}

# --- What the server may do: read those secrets, and accept a shell through Session Manager instead of SSH

data "aws_iam_policy_document" "assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["ec2.amazonaws.com"]
    }
  }
}

data "aws_iam_policy_document" "server" {
  statement {
    actions   = ["ssm:GetParameter"]
    resources = [for p in aws_ssm_parameter.secret : p.arn]
  }
  # Session Manager. AWS's ready-made policy for it could also read every other secret in the account.
  statement {
    actions = [
      "ssm:UpdateInstanceInformation",
      "ssmmessages:CreateControlChannel",
      "ssmmessages:CreateDataChannel",
      "ssmmessages:OpenControlChannel",
      "ssmmessages:OpenDataChannel",
    ]
    resources = ["*"]
  }
}

resource "aws_iam_role" "server" {
  name               = var.name
  assume_role_policy = data.aws_iam_policy_document.assume.json
}

resource "aws_iam_role_policy" "server" {
  name   = var.name
  role   = aws_iam_role.server.id
  policy = data.aws_iam_policy_document.server.json
}

resource "aws_iam_instance_profile" "server" {
  name = var.name
  role = aws_iam_role.server.name
}

# --- Network

resource "aws_vpc" "this" {
  cidr_block           = "10.30.0.0/16"
  enable_dns_hostnames = true
  tags                 = { Name = var.name }
}

resource "aws_internet_gateway" "this" {
  vpc_id = aws_vpc.this.id
  tags   = { Name = var.name }
}

# Not every zone in a region has every type of server.
data "aws_ec2_instance_type_offerings" "zones" {
  location_type = "availability-zone"
  filter {
    name   = "instance-type"
    values = [var.instance_type]
  }
}

resource "aws_subnet" "public" {
  vpc_id            = aws_vpc.this.id
  cidr_block        = "10.30.0.0/24"
  availability_zone = sort(data.aws_ec2_instance_type_offerings.zones.locations)[0]
  tags              = { Name = var.name }
}

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.this.id
  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.this.id
  }
  tags = { Name = var.name }
}

resource "aws_route_table_association" "public" {
  subnet_id      = aws_subnet.public.id
  route_table_id = aws_route_table.public.id
}

resource "aws_security_group" "web" {
  name        = var.name
  description = "Web traffic in, anything out"
  vpc_id      = aws_vpc.this.id
}

resource "aws_vpc_security_group_ingress_rule" "web" {
  for_each          = { http = 80, https = 443 } # Caddy proves it owns the domain and redirects on 80
  security_group_id = aws_security_group.web.id
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "tcp"
  from_port         = each.value
  to_port           = each.value
}

resource "aws_vpc_security_group_egress_rule" "all" {
  security_group_id = aws_security_group.web.id
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "-1"
}

# The address belongs to this card, not to the server, so it stays the same when the server is replaced.
resource "aws_network_interface" "server" {
  subnet_id       = aws_subnet.public.id
  security_groups = [aws_security_group.web.id]
  tags            = { Name = var.name }
}

resource "aws_eip" "server" {
  domain            = "vpc"
  network_interface = aws_network_interface.server.id
  tags              = { Name = var.name }
  depends_on        = [aws_internet_gateway.this]
}

resource "aws_route53_record" "site" {
  count   = var.route53_zone_id == null ? 0 : 1
  zone_id = var.route53_zone_id
  name    = var.domain
  type    = "A"
  ttl     = 300
  records = [aws_eip.server.public_ip]
}

# --- The server

data "aws_ssm_parameter" "ubuntu" {
  name = "/aws/service/canonical/ubuntu/server/24.04/stable/current/amd64/hvm/ebs-gp3/ami-id"
}

resource "aws_instance" "server" {
  ami                  = data.aws_ssm_parameter.ubuntu.insecure_value
  instance_type        = var.instance_type
  iam_instance_profile = aws_iam_instance_profile.server.name

  # A new version or setting makes a new server. The site is down for a few minutes while it starts.
  user_data_replace_on_change = true
  user_data = templatefile("${path.module}/start.sh.tftpl", {
    region           = var.region
    parameter_prefix = local.parameter_prefix
    secret_names     = local.secret_names
    secrets_version  = var.secrets_version
    settings         = local.settings
    compose          = file("${path.module}/compose.yaml")
    caddyfile        = file("${path.module}/Caddyfile")
  })

  primary_network_interface {
    network_interface_id = aws_network_interface.server.id
  }

  # One hop reaches the server itself but not the containers, so they can't borrow its permissions.
  metadata_options {
    http_tokens                 = "required"
    http_put_response_hop_limit = 1
  }

  root_block_device {
    volume_type = "gp3"
    volume_size = 20
    encrypted   = true
  }

  tags = { Name = var.name }

  lifecycle {
    ignore_changes = [ami] # a newer Ubuntu image alone is no reason to replace it. It updates itself
  }

  depends_on = [
    aws_eip.server,
    aws_route_table_association.public,
    aws_vpc_security_group_egress_rule.all,
    aws_iam_role_policy.server,
  ]
}
