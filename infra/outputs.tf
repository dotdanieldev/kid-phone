output "service_sid" {
  value = twilio_serverless_services_v1.kid_phone.sid
}

output "environment_domain" {
  value = local.fn_domain
}

output "admin_url" {
  value = "https://${local.fn_domain}/index.html"
}

output "phone_number" {
  value = twilio_api_accounts_incoming_phone_numbers.line.phone_number
}

output "sip_domain" {
  value = local.sip_domain
}
