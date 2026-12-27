# terraform test: checks the plan against made-up AWS answers. Needs no account and creates nothing.

mock_provider "aws" {
  mock_data "aws_iam_policy_document" {
    defaults = { json = "{\"Version\":\"2012-10-17\",\"Statement\":[]}" }
  }
  mock_data "aws_ec2_instance_type_offerings" {
    defaults = { locations = ["us-east-1b", "us-east-1a"] }
  }
  mock_data "aws_ssm_parameter" {
    defaults = { insecure_value = "ami-0123456789abcdef0" }
  }
}

variables {
  domain                   = "resume.example.com"
  image_tag                = "0123456789abcdef0123456789abcdef01234567"
  supabase_url             = "https://test.supabase.co"
  supabase_publishable_key = "public"
  database_url             = "postgresql://user:hunter2@example.com/postgres"
}

run "server" {
  command = apply
  assert {
    condition     = aws_instance.server.metadata_options[0].http_tokens == "required" && aws_instance.server.metadata_options[0].http_put_response_hop_limit == 1
    error_message = "Containers must not reach the server's permissions."
  }
  assert {
    condition     = toset([for r in aws_vpc_security_group_ingress_rule.web : r.from_port]) == toset([80, 443])
    error_message = "Only web traffic may come in."
  }
  assert {
    condition     = strcontains(aws_instance.server.user_data, "retry secret DATABASE_URL") && !strcontains(aws_instance.server.user_data, "hunter2")
    error_message = "The start script must fetch the secrets, never contain them."
  }
  assert {
    condition     = length(aws_ssm_parameter.secret) == 1 && length(aws_route53_record.site) == 0
    error_message = "Without a model or a zone, neither an AI key nor a DNS record should be made."
  }
}

run "with_ai_and_dns" {
  command = apply
  variables {
    ai_model        = "some/model"
    ai_api_key      = "key"
    route53_zone_id = "Z123"
  }
  assert {
    condition     = contains(keys(aws_ssm_parameter.secret), "AI_API_KEY") && length(aws_route53_record.site) == 1
    error_message = "The AI key must be stored and the DNS record made."
  }
}

run "model_without_key" {
  command = plan
  variables {
    ai_model = "some/model"
  }
  expect_failures = [var.ai_model]
}
