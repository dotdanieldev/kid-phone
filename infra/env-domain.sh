#!/bin/sh
# Prints {"domain": "<function domain>"} for a Serverless environment.
# The twilio provider does not expose the environment's domain_name, so ask the API.
# Auth comes from the same env vars the provider uses (TWILIO_API_KEY / TWILIO_API_SECRET),
# passed to curl on stdin (-K -) so the secret never appears in the process list.
# Args: service_sid environment_sid
set -eu
body=$(printf 'user = "%s:%s"\n' "$TWILIO_API_KEY" "$TWILIO_API_SECRET" |
  curl -fsS -K - "https://serverless.twilio.com/v1/Services/$1/Environments/$2")
domain=$(printf '%s' "$body" | sed -n 's/.*"domain_name": *"\([^"]*\)".*/\1/p')
[ -n "$domain" ] || { echo "no domain_name in response" >&2; exit 1; }
printf '{"domain": "%s"}\n' "$domain"
