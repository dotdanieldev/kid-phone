terraform {
  required_version = ">= 1.13"

  required_providers {
    twilio = {
      source  = "twilio/twilio"
      version = "0.18.46" # pinned exactly: provider is unmaintained, see DESIGN.md
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.9"
    }
    external = {
      source  = "hashicorp/external"
      version = "~> 2.4"
    }
    local = {
      source  = "hashicorp/local"
      version = "~> 2.9"
    }
  }

  # Native state encryption. Passphrase comes from TF_VAR_state_passphrase.
  # Docs: https://opentofu.org/docs/language/state/encryption/
  encryption {
    key_provider "pbkdf2" "main" {
      passphrase = var.state_passphrase
    }

    method "aes_gcm" "main" {
      keys = key_provider.pbkdf2.main
    }

    state {
      method   = method.aes_gcm.main
      enforced = true
    }

    plan {
      method   = method.aes_gcm.main
      enforced = true
    }
  }
}
