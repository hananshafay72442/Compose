# Connections

## Moodle and Moellim

Students select a reviewed campus and enter their Moodle username and password. For generic campuses, Compose requires valid public mobile configuration before sending the password. It checks that mobile services are enabled and login type is direct app authentication, then requests the student's token from `/login/token.php` using the `moodle_mobile_app` service. This uses the student's own access without requiring a university-issued integration key. A campus must enable the service and permit the account to use it.

A published browser SSO login type stops the direct credential flow before the password exchange. An explicitly disabled mobile service also stops it. Moodle defines login type 1 as direct app sign-in, 2 as browser and 3 as embedded browser. Generic campuses with unavailable, malformed or inconclusive public configuration stop before the password exchange. Riphah retains its existing fixed-origin API/web-session fallback. SSO, MFA and CAPTCHA are handled on the university's own portal. Compose offers calendar export instead of attempting those sign-in steps.

Riphah retains the existing Moellim web-session fallback. That adapter is limited to its configured campus. It imports dashboard work, checks assignment submission status and reads visible course material headings. See [Moellim upload announcements](synchronization.md#moellim-uploads-in-compose-announcements) for room controls and limitations. The fallback is not applied to other campuses. An existing authorized Moodle token remains available as an advanced Riphah option.

Moodle tokens must allow `core_webservice_get_site_info` and `core_enrol_get_users_courses`. Other functions determine the actual import capabilities. Courses can still sync when optional quiz, forum or calendar functions are absent. Assignment completion requires both `mod_assign_get_assignments` and `mod_assign_get_submission_status`. Only an explicit `submitted` response marks the work done. Draft, new and reopened states clear an earlier university-confirmed submission. Missing, denied and failed responses retain the last confirmed state.

For more than 40 assignments, submission checks rotate through batches across sync cycles. Third-party tools such as Turnitin can have separate submission workflows whose state Moodle does not expose through these functions. The connected screen reports the available submission capability.

## Canvas Calendar

1. Sign in to the university's own Canvas portal.
2. Open Calendar, then Calendar Feed.
3. Copy the private subscription URL and paste it into Compose.
4. Confirm the timezone used for floating times and all-day dates.

The link grants read access to its calendar. Compose validates the host, feed path and returned calendar before saving an encrypted connection. A Developer Key, OAuth client or campus password is unnecessary. Calendar feeds provide no reliable assignment submission state, so students complete these deadlines manually in Compose. An item disappearing from the feed never counts as submitted.

Canvas documents an export window of the past 30 days and next 366 days, up to 1,000 items, with To Do items excluded. The data in a particular feed depends on the student's courses and campus configuration. A university's calendar may have a wider or narrower range. Compose cannot recover deadlines omitted by the university.

## Pakistani campuses and calendar alternatives

Riphah and NUST have reviewed Moodle routes. Current API access is checked at connection time. FAST, LUMS and IBA document Sakai. When available, students can generate a subscription from Home → Calendar → Publish (private) → Generate. These calendar routes remain labelled conditional because campus policy may hide export or limit events. The students' campus passwords are never requested for Sakai.

NUST, COMSATS, AIOU, UET Lahore, Air University, Bahria, GIKI, Virtual University and SZABIST remain unverified in this directory. Their published portals or documentation do not establish a current compatible private calendar/API endpoint for the whole institution. AIOU additionally uses semester-specific AAGHI entry points. Compose offers official guidance and manual deadlines for these entries. Campus URLs must be reviewed before adding credential support.

## Sources

- [Moodle mobile authentication and service configuration](https://docs.moodle.org/502/en/Moodle_app_guide_for_admins)
- [Moodle calendar export](https://docs.moodle.org/400/en/Calendar_export)
- [Canvas iCal feed contents and limits](https://community.instructure.com/en/instructure/kb/articles/662804-how-do-i-view-the-calendar-ical-feed-to-import-and-subscribe-to-an-external-calendar)
- [Sakai private calendar subscription](https://sakai.screenstepslive.com/s/sakai_help/m/114554/l/1629287-what-is-the-calendar-in-my-home-site)
- Individual campus evidence is linked in the directory.

