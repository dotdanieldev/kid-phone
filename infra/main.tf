# Credentials: TWILIO_ACCOUNT_SID (or TWILIO_SUBACCOUNT_SID), TWILIO_API_KEY, TWILIO_API_SECRET.

resource "random_string" "suffix" {
  length  = 5
  lower   = true
  upper   = false
  numeric = true
  special = false
}

# --- Serverless (code is deployed by the toolkit; Tofu owns service, env, vars) ---

resource "twilio_serverless_services_v1" "kid_phone" {
  unique_name         = "kid-phone-${random_string.suffix.result}"
  friendly_name       = "Kid Phone"
  include_credentials = true
  ui_editable         = false
}

resource "twilio_serverless_services_environments_v1" "prod" {
  service_sid   = twilio_serverless_services_v1.kid_phone.sid
  unique_name   = "prod"
  domain_suffix = "prod"
}

# The provider doesn't expose the environment's domain_name; read it from the API.
data "external" "env_domain" {
  program = [
    "${path.module}/env-domain.sh",
    twilio_serverless_services_v1.kid_phone.sid,
    twilio_serverless_services_environments_v1.prod.sid,
  ]
}

locals {
  fn_domain  = data.external.env_domain.result.domain
  sip_domain = "kid-phone-${random_string.suffix.result}.sip.twilio.com"
}

resource "twilio_sync_services_v1" "kid_phone" {
  friendly_name = "kid-phone"
}

# --- Number and emergency address ---

resource "twilio_api_accounts_addresses" "emergency" {
  customer_name        = var.emergency_customer_name
  street               = var.emergency_street
  city                 = var.emergency_city
  region               = var.emergency_region
  postal_code          = var.emergency_postal_code
  iso_country          = "US"
  friendly_name        = "Kid Phone E911"
  emergency_enabled    = true
  auto_correct_address = true
}

# Known provider issue: a number can't be destroyed while emergency_address_sid is set,
# and fields can't be blanked. To destroy: clear the address on the number by hand first.
resource "twilio_api_accounts_incoming_phone_numbers" "line" {
  area_code             = var.area_code
  friendly_name         = "Kid Phone"
  voice_url             = "https://${local.fn_domain}/incoming"
  voice_method          = "POST"
  emergency_address_sid = twilio_api_accounts_addresses.emergency.sid
  emergency_status      = "Active" # required before the SIP domain accepts it as emergency caller
}

# --- SIP domain, credentials ---

resource "random_password" "sip" {
  length      = 24
  special     = false # keeps XML/HT801 escaping out of the picture
  min_lower   = 1
  min_upper   = 1
  min_numeric = 1
}

resource "twilio_api_accounts_sip_credential_lists" "ht801" {
  friendly_name = "kid-phone-ht801"
}

resource "twilio_api_accounts_sip_credential_lists_credentials" "ht801" {
  credential_list_sid = twilio_api_accounts_sip_credential_lists.ht801.sid
  username            = var.sip_username
  password            = random_password.sip.result
}

resource "twilio_api_accounts_sip_domains" "kid_phone" {
  domain_name               = local.sip_domain
  friendly_name             = "Kid Phone"
  voice_url                 = "https://${local.fn_domain}/outgoing"
  voice_method              = "POST"
  sip_registration          = true
  secure                    = true
  emergency_calling_enabled = true
  emergency_caller_sid      = twilio_api_accounts_incoming_phone_numbers.line.sid
}

resource "twilio_api_accounts_sip_domains_auth_calls_credential_list_mappings" "calls" {
  domain_sid          = twilio_api_accounts_sip_domains.kid_phone.sid
  credential_list_sid = twilio_api_accounts_sip_credential_lists.ht801.sid
}

resource "twilio_api_accounts_sip_domains_auth_registrations_credential_list_mappings" "registrations" {
  domain_sid          = twilio_api_accounts_sip_domains.kid_phone.sid
  credential_list_sid = twilio_api_accounts_sip_credential_lists.ht801.sid
}

# --- Function environment variables (all owned here, see DESIGN.md) ---

locals {
  fn_vars = {
    SYNC_SERVICE_SID = twilio_sync_services_v1.kid_phone.sid
    SIP_DOMAIN       = local.sip_domain
    SIP_USERNAME     = var.sip_username
    KID_NUMBER       = twilio_api_accounts_incoming_phone_numbers.line.phone_number
    ADMIN_PASSWORD   = var.admin_password
  }
}

resource "twilio_serverless_services_environments_variables_v1" "vars" {
  # keys are not secret; the map is (ADMIN_PASSWORD), so for_each needs nonsensitive()
  for_each = nonsensitive(toset(keys(local.fn_vars)))

  service_sid     = twilio_serverless_services_v1.kid_phone.sid
  environment_sid = twilio_serverless_services_environments_v1.prod.sid
  key             = each.key
  value           = local.fn_vars[each.key]
}

# --- HT801 provisioning file (build artifact, gitignored; upload by hand) ---

resource "local_sensitive_file" "ht801_config" {
  filename        = "${path.module}/../build/ht801-config.xml"
  file_permission = "0600"
  content = templatefile("${path.module}/ht801-config.xml.tftpl", {
    sip_domain   = local.sip_domain
    sip_username = var.sip_username
    sip_password = random_password.sip.result
  })
}
