variable "name" {
  description = "Starts the name of everything created."
  type        = string
  default     = "resume-forge"
}

variable "site_url" {
  description = "Address people open. Anything but http://localhost needs https:// and Supabase sign-in."
  type        = string
  default     = "http://localhost:8080"
  validation {
    condition     = can(regex("^(https://[a-z0-9.-]+(:[0-9]+)?|http://localhost(:[0-9]+)?)$", var.site_url))
    error_message = "Use http://localhost:PORT, or https:// and a name, with nothing after it."
  }
}

variable "bind_address" {
  description = "Address on this computer to answer on. The default is only reachable from the computer itself."
  type        = string
  default     = "127.0.0.1"
}

variable "port" {
  description = "Port on this computer to answer on."
  type        = number
  default     = 8080
}

variable "supabase_url" {
  description = "https://YOUR-PROJECT.supabase.co. Leave out to sign in as the made-up person, Alex."
  type        = string
  default     = ""
  validation {
    condition     = var.supabase_url != "" || startswith(var.site_url, "http://localhost")
    error_message = "Supabase is needed unless site_url is http://localhost, because otherwise anyone could sign in."
  }
}

variable "supabase_publishable_key" {
  description = "Supabase's publishable key. It's meant to be public."
  type        = string
  default     = ""
  validation {
    condition     = (var.supabase_url == "") == (var.supabase_publishable_key == "")
    error_message = "Set supabase_url and supabase_publishable_key together."
  }
}

variable "database_url" {
  description = "A Postgres address to use. Leave out to keep the data in a database here."
  type        = string
  default     = null
  sensitive   = true
}

variable "ai_base_url" {
  description = "Any OpenAI-compatible address. For Ollama on this computer: http://host.docker.internal:11434/v1"
  type        = string
  default     = "https://openrouter.ai/api/v1"
}

variable "ai_api_key" {
  description = "OpenRouter key."
  type        = string
  default     = ""
  sensitive   = true
}

variable "ai_model" {
  description = "Leave empty to run without AI."
  type        = string
  default     = ""
}

variable "ai_check_model" {
  description = "A second model for checking edits. Uses ai_model when empty."
  type        = string
  default     = ""
}

variable "ai_timeout_seconds" {
  type    = number
  default = 120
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
