# University integration and notifications

## University connections

Compose connects supported university platforms through the integration UI. Credentials are private; set a stable `MOODLE_TOKEN_KEY` for encrypted stored connection data. Keep provider addresses and service settings consistent with the target institution. Personal connections and room-shared course links have different visibility and permissions.

Synchronization uses a background worker and stored course/activity records. Moodle checks run about every five minutes and calendar checks about every fifteen minutes. Manual sync and error/retry states are available. Expired permissions, provider outages and unsupported services must remain visible to the user. Do not repeatedly retry rejected credentials without addressing the underlying error.

Room course sharing is administrator-controlled and supports multiple mapped courses. Deduplication should prevent the same source activity becoming duplicate deadlines or notifications through personal and room connections. Test this with authorized test courses before changing sync behavior.

See the [University guide](../university/README.md) for listed providers, platform limits and connection instructions.

## Events, deadlines and push

Events describe scheduled activities. Deadlines track due work and completion. The personal calendar shows scheduled items and lets users filter by source. Reminder preferences, timezone conversion, cancellation/rescheduling and current membership determine delivery. A user disabling device push should not receive device notifications for that subscription.

Configure `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` for browser push. Users must allow browser notifications and enable the relevant preferences. Background workers must keep running for delivery when tabs are closed; browser/OS restrictions can still affect arrival.

Release checks must include two accounts, more than one device when available, opt-out, timezone boundaries, changed event times, revoked membership and duplicate source activities. Automated tests mock external services; they do not prove live provider, email or push delivery.
