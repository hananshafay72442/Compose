# University connections

Compose supports one private university account per user: Moellim (Riphah credentials or API token), Moodle (authorized REST token), or Canvas (personal access token, where the institution permits it). Switching platforms requires disconnecting first. Existing Moellim connections and old /dashboard/moellim bookmarks continue working.

## Approved servers

Defaults: the configured MOODLE_URL for Moellim/Moodle, and https://canvas.instructure.com for Canvas. Institution-specific hosts must be approved by the deployment operator; arbitrary frontend URLs are never used for authenticated requests.

Set UNIVERSITY_SITES to a JSON array, for example:

```json
[{"provider":"moodle","name":"University Moodle","url":"https://lms.example.edu"},{"provider":"canvas","name":"University Canvas","url":"https://example.instructure.com"}]
```

These must be trusted HTTPS origins (a Moodle installation subpath is allowed). Never add private infrastructure or a host controlled by an untrusted party. Tokens stay encrypted with MOODLE_TOKEN_KEY. Requests disallow redirects. No new OAuth application setup is needed for token connections. Google Classroom and Blackboard are not shown as connectable because institution/developer authorization has not been configured.

Moodle API tokens require the functions documented by the existing Moodle client; the server reports missing permissions. Moellim's web-session fallback remains restricted to its configured server. Canvas synchronizes enrolled courses and published assignments (including quiz assignments) and due dates; it does not import grades or submissions. Canvas availability depends on the institution enabling tokens and permitting the requested API access. Real institution accounts still need to be tested by their account holders.

## Room sharing

University → Share with a room. Owners/admins can add multiple synchronized courses to a room, or select All courses to include current and future courses automatically. One connecting admin per room prevents competing imports. Existing deadlines import immediately; future successful background syncs update shared deadlines. Stable provider/site/activity IDs prevent duplicates. The combined personal deadline list and dashboard show one copy when a personal university activity and shared room deadline have the same identity and due time; room-only/source filters preserve their own records. Existing activities receive these identities during migration. New deadlines and changed due dates create room alerts, with device push governed by member settings; the existing reminder worker handles advance reminders.

Only titles, course names, dates and source links are copied. Private activity descriptions, tokens, grades and submission status are not shared. Dates may be personalized to the connecting account; each member should verify their own date. Removing admin access or archiving a room stops further imports. Disconnecting an account/room stops updates and preserves existing shared deadlines. Removing an activity from the connecting user's pending list does not mark it completed for everyone else.

## Assets

Moellim uses a distinct Compose-designed book badge to distinguish the Riphah connector; it is not an official university seal. Moodle and Canvas brand marks are sourced from Simple Icons (https://github.com/simple-icons/simple-icons, CC0). Brand marks remain the property of their respective owners; no affiliation is implied. The University calendar/document illustration is inline SVG with CSS motion and reduced-motion support.
