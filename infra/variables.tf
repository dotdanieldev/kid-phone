variable "state_passphrase" {
  type        = string
  sensitive   = true
  description = "Passphrase for state/plan encryption (min 16 chars). Set via TF_VAR_state_passphrase."
}

variable "admin_password" {
  type        = string
  sensitive   = true
  description = "Shared admin UI password, set as the ADMIN_PASSWORD Function env var."

  validation {
    condition     = length(var.admin_password) >= 20
    error_message = "admin_password must be at least 20 characters."
  }
}

variable "emergency_customer_name" {
  type        = string
  description = "Name on the E911 address."
}

variable "emergency_street" {
  type        = string
  description = "Street address for E911."
}

variable "emergency_city" {
  type        = string
  description = "City for E911."
}

variable "emergency_region" {
  type        = string
  default     = "WI"
  description = "State for E911."
}

variable "emergency_postal_code" {
  type        = string
  description = "ZIP code for E911."
}

variable "area_code" {
  type        = string
  default     = "414"
  description = "Area code for the purchased number."
}

variable "sip_username" {
  type        = string
  default     = "kidphone"
  description = "SIP username the HT801 registers with."
}
