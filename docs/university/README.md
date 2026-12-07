# University integration

The University page has a locally searched directory, campus-specific connection instructions, existing course/deadline views and room sharing. University code remains on the `university` branch until reviewed.

- [Connections and capability limits](connections.md)
- [Reviewed university directory](directory.md)
- [Synchronization and operations](synchronization.md)
- [Security and validation](security.md)
- [Search, setup flow and university logos](interface.md)
- [Public route audit](public-route-audit.json)
- [Logo provenance](logo-sources.json)

## Scope

The initial directory contains 68 reviewed entries across 14 country/group codes. Fifty-nine entries offer a connection route that is validated against the student's account or private feed. Nine Pakistani campus portals are explicitly unverified and offer official portal links and manual deadlines. “Other Canvas university” accepts a student-issued feed from a hosted Instructure tenant, extending coverage beyond the named directory.

A directory entry confirms only what its evidence supports. Platform confirmation, campus calendar documentation and successful personal authorization are different checks. No student credentials were available during research, so authenticated university access is verified when a student connects. None of these entries represents institutional endorsement or a legal determination about an individual student's data-sharing permissions.

Canvas calendar imports provide events and due dates. They expose calendar groups when present in event categories or titles. Full course rosters and submission confirmation require the relevant Moodle API permissions. Existing authorized Canvas API-token connections continue to work, while the new Canvas setup uses calendar links.

