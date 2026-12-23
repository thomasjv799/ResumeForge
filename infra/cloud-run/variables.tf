variable "project_id" {
  description = "Google Cloud project to create everything in. Use one that holds nothing else."
  type        = string
}

variable "region" {
  description = "Where it runs. Pick one near the Supabase project."
  type        = string
  default     = "us-central1"
}

variable "name" {
  description = "Starts the name of everything created."
  type        = string
  default     = "resume-forge"
}

variable "image_prefix" {
  description = "Where the Publish images workflow puts the images."
  type        = string
  default     = "ghcr.io/thomasjv799/resumeforge"
}

variable "image_tag" {
  description = "The full commit id of the images to run."
  type        = string
  validation {
    condition     = can(regex("^[0-9a-f]{40}$", var.image_tag))
    error_message = "Use the full 40-character commit id, so it's always clear which code is running."
  }
}

variable "site_url" {
  description = "Public address, once a custom domain points here. Leave out to use the run.app address."
  type        = string
  default     = null
  validation {
    condition     = var.site_url == null || can(regex("^https://[a-z0-9.-]+$", var.site_url))
    error_message = "Use https:// and the name only, with nothing after it."
  }
}

variable "supabase_url" {
  description = "https://YOUR-PROJECT.supabase.co"
  type        = string
  validation {
    condition     = can(regex("^https://[^/]+$", var.supabase_url))
    error_message = "Use the project's https:// address, with nothing after it."
  }
}

variable "supabase_publishable_key" {
  description = "Supabase's publishable key. It's meant to be public."
  type        = string
}

variable "database_url" {
  description = "Supabase's session pooler address, with the password. Never saved in the state file."
  type        = string
  sensitive   = true
  ephemeral   = true
}

variable "ai_api_key" {
  description = "OpenRouter key. Needed when ai_model is set. Never saved in the state file."
  type        = string
  default     = null
  sensitive   = true
  ephemeral   = true
}

variable "secrets_version" {
  description = "Raise this by one after changing database_url or ai_api_key. Terraform can't see those change."
  type        = number
  default     = 1
}

variable "ai_model" {
  description = "OpenRouter model. Leave empty to run without AI."
  type        = string
  default     = ""
  validation {
    condition     = var.ai_model == "" || var.ai_api_key != null
    error_message = "ai_api_key is needed when ai_model is set."
  }
}

variable "ai_check_model" {
  description = "A second model for checking edits. Uses ai_model when empty."
  type        = string
  default     = ""
}

variable "daily_tailorings" {
  type    = number
  default = 5
}

variable "daily_messages" {
  type    = number
  default = 30
}

variable "monthly_ai_budget_usd" {
  type    = number
  default = 20
}
