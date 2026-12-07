# Security

Credentials are sent only to reviewed/configured Moodle origins. Generic Moodle password exchange requires public confirmation of enabled mobile services and direct app login (type 1). Browser login types 2/3, disabled services and inconclusive configuration stop before credentials are sent. Passwords are exchanged once and never stored. Riphah's existing adapter retains encrypted session cookies. Calendar links, access tokens and HTTP cache validators are encrypted with `MOODLE_TOKEN_KEY`. Responses expose the campus portal and connection capabilities, while keeping private subscription URLs and tokens server-side. Disconnection deletes the personal connection and imports.

Calendar connections accept HTTPS exports with explicit Canvas, Moodle or Sakai feed paths. They reject userinfo, fragments, nonstandard ports, control characters, traversal and arbitrary resource paths. Hosted Canvas URLs use a single `*.instructure.com` tenant label. New self-hosted campuses require a reviewed directory entry or existing approved configuration. Canvas can return its internal Instructure tenant hostname instead of its campus login alias, so a reviewed campus may accept that hosted feed hostname.

The new calendar and generic Moodle transport resolves the host, rejects any non-global address, then pins the connection to an approved address. TLS still verifies the original hostname and certificate. Redirects are rejected, proxies are not inherited, and bounded streaming limits decoded responses. This prevents a pasted feed URL from reaching loopback, private networks or metadata addresses through DNS changes or redirects. Riphah's pre-existing web-session adapter and legacy Canvas-token adapter retain their separate, fixed/configured-origin transport behavior.

Connection creation, disconnection, settings changes and manual completion use the existing authenticated and CSRF-protected API. University status and imports remain private to the authenticated account. The directory is public institutional metadata behind an authenticated, privately cached endpoint. Input size, per-user request budgets, network slots, synchronization leases and backoff bound expensive work.

Campus HTML is reduced to plain text. Imported event URLs accept HTTPS and reject executable URL schemes and private-feed paths. Calendar data is parsed as data and is never executed. No feed URL is returned to a room or embedded in a notification. Sharing continues to use the existing explicit room-owner/admin action and membership checks.

Students must use exports and account access permitted by their campus policies. Public documentation confirms a platform or export facility, while a student's actual permission is checked at connection time. CAPTCHA, MFA and university restrictions are not bypassed. New campuses do not use automated browser sign-in or credential scraping.

## References

- [OWASP SSRF prevention guidance](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html)
- [Moodle mobile authentication](https://docs.moodle.org/502/en/Moodle_app_guide_for_admins)
- [Canvas calendar feed](https://community.instructure.com/en/instructure/kb/articles/662804-how-do-i-view-the-calendar-ical-feed-to-import-and-subscribe-to-an-external-calendar)

