#!/usr/bin/env bash
# Deploys Function code + assets only. Service and env vars are owned by Tofu.
set -euo pipefail
cd "$(dirname "$0")/.."

service_sid=$(tofu -chdir=infra output -raw service_sid)
env_file=$(mktemp) # mode 600
trap 'rm -f "$env_file"' EXIT
# twilio-run reads credentials from ACCOUNT_SID/AUTH_TOKEN in the --env file (an API
# key + secret work there) and strips both before uploading, so nothing is uploaded
# as a Function env var and the secret stays off the command line.
printf 'ACCOUNT_SID=%s\nAUTH_TOKEN=%s\n' "$TWILIO_API_KEY" "$TWILIO_API_SECRET" > "$env_file"

# --service-sid targets the Tofu-created service (no new service); no variables are removed.
npx twilio-run deploy \
  --service-sid "$service_sid" \
  --environment prod \
  --env "$env_file" \
  --runtime node24

echo "Admin UI: $(tofu -chdir=infra output -raw admin_url)"
