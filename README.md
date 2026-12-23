<p align="center"><img src="assets/header.svg" alt="Kid Phone" width="100%"></p>

# kid-phone

A restricted phone line for the kids: an analog phone behind a Grandstream HT801 v2, with Twilio as the phone service. Calls go only to and from an approved list and only during allowed hours (Central Time). Both parents manage the list from a mobile web page. 911 always works. Full spec: [DESIGN.md](DESIGN.md).

<p align="center">
  <img src="docs/screenshots/login.png" alt="Sign-in screen" width="250">
  <img src="docs/screenshots/contacts.png" alt="Contact list with incoming, outgoing and off-hours checkboxes" width="250">
  <img src="docs/screenshots/settings.png" alt="Settings: phone off switch and school/weekend night schedules" width="250">
</p>
<p align="center"><sub>Admin page on a phone (sample data).</sub></p>

## One-time setup

1. **Twilio:** create a subaccount, then a Standard API key inside it. Note the subaccount SID (`AC...`), key SID (`SK...`) and secret.
2. **Geo permissions:** in the subaccount, Voice > Geo Permissions, enable US/Canada only.
3. **1Password:** the Login item **Kid Phone** in the **Shared** vault holds everything `fnox.toml` reads. Its `password` is the admin password (generated), and `state-passphrase` is generated too. Replace each `REPLACE_ME`: `twilio-account-sid` (the subaccount SID), `twilio-api-key`, `twilio-api-secret`, `emergency-name`, `emergency-street`, `emergency-city`, `emergency-postal-code`. `emergency-region` is preset to WI. After the first apply, add the admin URL as the item's website so 1Password autofills the sign-in.
4. **Build:** `mise install`, `npm ci`, `mise run init`, `mise run apply`, `mise run deploy`. Deploy prints the admin URL.
5. **HT801:** factory-reset it, then upload `build/ht801-config.xml` in its web UI (Maintenance > Upgrade and Provisioning > Config File Upload; the menu name may differ by firmware). Reboot it and confirm it registers in the Twilio console (SIP Domain > Registrations). `mise run ht801` prints the file path.
6. **911 check:** call 933 from the phone and confirm the address read back.
7. **Admin:** open the admin URL, sign in, and add both parents with "Allow during off hours" checked.

## Day to day

Open the admin page on your phone. Each contact has Incoming, Outgoing and "Allow during off hours" checkboxes, which save when tapped. Settings has a "Phone off" switch (911 and contacts allowed during off hours still go through), the weekday and weekend off/on times, and which nights count as weekend.

To change the admin password, update the Kid Phone item's `password` in 1Password and run `mise run apply`. This signs everyone out.

## Troubleshooting

- Incoming calls fail: set HT801 parameter P243 to 0.
- Registration fails over TLS: set P8463 (validate server certificate) to 0 to test.
- Incoming call rings but drops with an error tone on pickup: send the HT801's syslog (it only uses UDP port 514) to a machine on the LAN and look at the SIP replies. A `488 Not Acceptable Here` means the SRTP settings don't match: Twilio offers SRTP only when the `<Sip>` URI has `;secure=true` (the incoming function adds it). Twilio's alert for this is a misleading 32011.
- Twilio's alerts show a `192.168.x.x` address: set FXS Port → "SIP REGISTER Contact Header Uses" to WAN Address (P4437=1, in the generated config) and reboot the HT801.
- No caller ID: the HT801 sends it (Bellcore FSK) between the first and second ring, so let it ring twice; the phone itself needs a caller ID display.
- Calls to a valid number are ignored: check the dial plan (`911`, `933`, 10 digits, `1` + 10 digits).
- Caller ID shows only the number: the contact name is sent from the From header, and the phone network may drop it. The number is the fallback.

## Known provider issues

The `twilio/twilio` provider (0.18.46) is marked "PILOT" and unmaintained. You can't destroy a number while `emergency_address_sid` is set, so clear it first. Fields can't be blanked once set, so change them instead.

## State

Tofu state is local, encrypted, gitignored (`infra/terraform.tfstate`) and lives under `~/Sync`, so Syncthing copies it. It is not in git. If you lose it, you must re-import the resources.
