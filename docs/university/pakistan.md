# Pakistan integration review

Reviewed on 8 December 2026. These are public feasibility checks, not authenticated student-account tests. No student credentials were supplied or used. The [recorded checks](pakistan-route-review.json) include excluded candidates as well as the new directory entries.

## Added routes

| University / group | Approved Moodle origin | Evidence |
| --- | --- | --- |
| NUML: Arts and Humanities; Engineering and Computing | https://lms2.numl.edu.pk | [University portal directory](https://numl.edu.pk/lms) and [faculty-specific sign-in page](https://lms2.numl.edu.pk/login/index.php) |
| NUML: Management Sciences; Social Sciences; Languages | https://lms1.numl.edu.pk | [University portal directory](https://numl.edu.pk/lms) and [sign-in page](https://lms1.numl.edu.pk/login/index.php) |
| NUML: Regional campuses | https://lms3.numl.edu.pk | [University portal directory](https://numl.edu.pk/lms) and [regional-campus sign-in page](https://lms3.numl.edu.pk/login/index.php) |
| Institute of Business Management | https://lms.iobm.edu.pk/moodle | [Official Moodle sign-in](https://lms.iobm.edu.pk/moodle/login/index.php) |
| Institute of Space Technology | https://lms.ist.edu.pk | [Official LMS](https://lms.ist.edu.pk) |

All five origins returned public mobile configuration with enabled mobile services and login type 1 (direct app sign-in). Compose rechecks that configuration before sending credentials. Account permissions still determine which courses, deadlines and submission statuses can be read. Calendar links are an alternative when the university exposes an export.

NUML is intentionally split into three entries: the university’s own pages assign faculties and regional campuses to different hosts. The bare `lms.numl.edu.pk` currently serves a university information page and is not used as a Moodle origin. IoBM’s `/moodle` path is preserved in both API and calendar URLs. Each new institution uses locally stored official artwork with [recorded provenance](logo-sources.json).

## Reviewed without enabling a connector

| Institution | Finding |
| --- | --- |
| Abasyn University | The [university documents Moodle-based online courses](https://abasyn.edu.pk/online-courses). Public searches also found Abasyn-branded `auplms.com` and semester-specific `auplmscs.com` sites. The current checks returned 403 for those sites and could not establish a university-linked, current export or direct-sign-in route. No connector is added and no university password is sent to those domains. |
| Forman Christian College University | Its [official FAQ](https://lms.fccollege.edu.pk/course/view.php?id=5) documents Moodle mobile access, but the current configuration check returned 403. No new route is advertised without verifying current access. |
| University of Health Sciences | Its [IT department documents Moodle](https://uhs.edu.pk/itdepart.php), but the current LMS and configuration checks returned 403. |
| University of Management and Technology | Published course outlines refer to the OIT Moodle installation; its current endpoint checks returned 503. |
| International Islamic University Islamabad | Its [official FAQ](https://lms.iiu.edu.pk/faq) describes a move from Moodle to Google Classroom. The supported Moodle/private-feed flow is not established for current accounts. |
| Arid | The earlier [review](directory.md) remains applicable: the university’s custom UMS workflow does not document a compatible student API or private calendar export. |

A failed public check does not prove an institution forbids integration or that every student is unable to connect. It means this review could not justify adding another advertised route. Re-review official host ownership, current campus assignment and export/API permissions before enabling any excluded candidate.
