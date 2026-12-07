# University search and setup

The initial screen contains a heading and a search field. It does not preselect Riphah, fetch the directory, render university results, or show credentials.

Focusing search loads the directory once. Suggestions show eight rows at a time with university marks, names and countries. Search normalizes accents, matches every query word, supports curated abbreviations and filters by country. The index is memoized; typing makes no server requests. Show more adds eight results, and the results area scrolls independently.

The picker supports Up/Down, Enter, Escape and pointer selection. Focus moves to the selected university heading. Changing the search clears the old selection and unmounts its form so credentials cannot be reused for another university.

After selection, the university name and logo appear above its available methods. Only the active method renders fields. Calendar instructions, timezone adjustment and compatibility evidence are collapsed initially. Passwords and existing tokens clear after a connection attempt. Accessible Show/Hide buttons reveal only the active field without submitting the form; visibility resets on every attempt, method change and university change. Unavailable institutions show a manual-deadline link and no connection form.

Portal links are secondary actions with vector external-link icons. Help and evidence links use consistent inline styling and announce that they open a new tab.

The design uses Compose’s typography, shared search treatment, palette variables, keyboard focus and reduced-motion behavior. Method controls wrap on narrow screens.

## University marks

Every directory entry references a local mark under `frontend/public/university/`. Named universities use their website artwork or icons, with recorded provenance in [logo-sources.json](logo-sources.json). A few icons were obtained from a cached copy of the university’s website icon; the record distinguishes these. The generic Canvas entry uses the existing Canvas platform mark.

Preserve official artwork and its aspect ratio. Bitmap assets are bounded to 160 pixels and stored as lossless WebP; vector artwork stays vector. Reverse artwork for Georgetown, Nottingham and NUST retains a university-colored background for contrast. Logos are lazy-loaded in results, and no third-party logo service is contacted by the application. An image failure falls back to initials. Administrator-added institutions without artwork also use initials.

The marks identify institutions; their names and trademarks belong to their respective owners. Compose does not imply university endorsement.

## Validation

Search tests exercise aliases, accents, country filtering and ranking. Directory tests check every advertised feed URL shape and local logo reference. Browser checks cover the empty first screen, keyboard selection, form switching, credential clearing, calendar payload/timezone, unavailable institutions, empty results, a single directory fetch, narrow screens and reduced motion. Axe reported no accessibility violations in the initial, selected and dark mobile states. All directory marks decoded successfully in Chromium. Layout checks covered 320, 360, 390, 768, 1024 and 1440 CSS pixels without horizontal overflow. These checks use fixture accounts and calendars; they do not establish live university authorization.

The production build and lint for the changed University files pass. The frontend suite passes 71 tests; the University and legacy Moodle suites pass 127 and 41 test executions respectively (some fixtures are inherited). Repository-wide lint still reports 28 errors and one warning in unchanged files outside University.
