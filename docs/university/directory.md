# Reviewed university directory

Reviewed on 8 December 2026. The directory contains 73 entries: 64 offer a conditional connection route and 9 currently have no verified connector. These counts describe routes, not successful student-account tests.

The machine-readable source is `backend/app/moellim/universities.json`. [Public route checks](public-route-audit.json) record portal HTTP responses and public mobile settings. A portal returning 200, redirecting to sign-in, or documenting an LMS does not establish permission to import a particular student’s data. Some sign-in providers reject automated public checks. Private feeds and account capabilities are validated when connecting.

Direct Moodle sign-in is available for Riphah’s existing connector, Cambridge, EPFL, IoBM, IST and NUML’s three faculty/regional portals. The generic sites’ current public configuration advertises enabled mobile services and direct app login. NUST’s old `/portal` returns 404; its root redirects to another system, so its connector is unavailable pending new evidence. Other Moodle sites use calendar links when their campus permits export. LUMS’s own Sakai help documents private publishing for students. FAST and IBA retain conditional calendar routes; their portals returned 503 during the public check, so live account access remains unverified.

[The final Pakistan review](pakistan.md) adds three NUML campus/faculty routes, IoBM and IST.

Arid was researched but not added. Its March 2026 [student manual](https://www.uaar.edu.pk/media/departments/UAAR%20Class%20Manual%20for%20Students.pdf) describes a custom UMS classroom and assignment workflow without documenting a compatible private calendar feed or supported student API.

| University | Country | Platform | Available methods | Evidence level | Sources |
| --- | --- | --- | --- | --- | --- |
| Monash University | AU | Moodle | Calendar link | calendar-conditional | [Source 1](https://www.monash.edu/student-academic-success/enhance-digital-capabilities/master-online-learning-systems/moodle/faqs/accessing-content/will-moodle-work-on-my-mobile-or-tablet) |
| University of Melbourne | AU | Canvas | Calendar link | calendar-documented | [Source 1](https://lms.unimelb.edu.au/staff/lms-faqs/subject-content/if-i-import-the-canvas-calendar-into-my-personal-calendar%2C-will-my-personal-events-sync-back-to-the-canvas-calendar), [Source 2](https://study.unimelb.edu.au/study-with-us/online-courses/current-students/online-systems-support/lms) |
| University of New South Wales | AU | Moodle | Calendar link | calendar-conditional | [Source 1](https://www.unsw.edu.au/student/managing-your-studies/academic-life/edtech/moodle) |
| University of Sydney | AU | Canvas | Calendar link | platform-confirmed | [Source 1](https://www.sydney.edu.au/students/it-support/canvas.html) |
| Concordia University | CA | Moodle | Calendar link | platform-confirmed | [Source 1](https://www.concordia.ca/students/new/online-guide.html) |
| University of British Columbia | CA | Canvas | Calendar link | platform-confirmed | [Source 1](https://canvas-faculty.sites.olt.ubc.ca/canvas-privacy/) |
| University of Toronto | CA | Canvas | Calendar link | platform-confirmed | [Source 1](https://teaching.utoronto.ca/student-support/) |
| École Polytechnique Fédérale de Lausanne | CH | Moodle | Sign-in, Calendar link | platform-confirmed | [Source 1](https://moodle.epfl.ch/calendar/view.php?lang=en&time=120260934000&view=month) |
| University of Helsinki | FI | Moodle | Calendar link | platform-confirmed | [Source 1](https://blogs.helsinki.fi/moodle-news/en/2014/10/20/moodle-mobile-use-to-note-for-teachers-and-students/) |
| King’s College London | GB | Moodle | Calendar link | platform-confirmed | [Source 1](https://blogs.kcl.ac.uk/digitaleducation/keats-upgrade-22-july-2025/) |
| University College London | GB | Moodle | Calendar link | calendar-conditional | [Source 1](https://ucldata.atlassian.net/wiki/spaces/ELearningStudentSupport/pages/64520201/Moodle+Quick+Start+Guide+for+Students) |
| University of Bath | GB | Moodle | Calendar link | platform-confirmed | [Source 1](https://www.bath.ac.uk/campaigns/mybath-app/) |
| University of Cambridge | GB | Moodle | Sign-in, Calendar link | platform-confirmed | [Source 1](https://help.uis.cam.ac.uk/system/files/documents/how-do-i-students.pdf#page=1) |
| University of Edinburgh | GB | Moodle | Calendar link | calendar-conditional | [Source 1](https://www.moodle.is.ed.ac.uk/mod/page/view.php?id=39654) |
| University of Nottingham | GB | Moodle | Calendar link | platform-confirmed | [Source 1](https://www.nottingham.ac.uk/studentservices/welcome/school-and-department-welcome/economics/moodle/index.aspx) |
| University of Oxford | GB | Canvas | Calendar link | platform-confirmed | [Source 1](https://canvas.ox.ac.uk/doc/api/account_calendars.html) |
| University of Portsmouth | GB | Moodle | Calendar link | platform-confirmed | [Source 1](https://myport.port.ac.uk/my-course/student-digital-platforms/guide-to-moodle) |
| University of Warwick | GB | Moodle | Calendar link | platform-confirmed | [Source 1](https://warwick.ac.uk/services/digitallearning/support/student-guides/moodle/moodlemobileapp/) |
| Hong Kong University of Science and Technology | HK | Canvas | Calendar link | platform-confirmed | [Source 1](https://ceidev.ust.hk/canvas/faqs-students) |
| University of Hong Kong | HK | Moodle | Calendar link | platform-confirmed | [Source 1](https://its.hku.hk/kb/access-moodle-on-hku-app/) |
| University of Amsterdam | NL | Canvas | Calendar link | platform-confirmed | [Source 1](https://student.uva.nl/en/information/canvas) |
| University of Twente | NL | Canvas | Calendar link | platform-confirmed | [Source 1](https://www.utwente.nl/.utwente_base/ws2016/download.shtml?f=8dr0I3b6VIAxzh5fJFYQ1_NitFNS_zs.qFw04sD48yQz2wfT.2fO_Mdc3Aefcogupz1Hb7g#page=1) |
| University of Oslo | NO | Canvas | Calendar link | platform-confirmed | [Source 1](https://www.uio.no/english/services/it/education/canvas/index.html) |
| University of Auckland | NZ | Canvas | Calendar link | calendar-documented | [Source 1](https://teachwell.auckland.ac.nz/canvas/blended-learning-activities/), [Source 2](https://cdn.auckland.ac.nz/assets/auckland/on-campus/student-support/personal-support/international-students/international-orientation/International%20Orientation%20S2%202021%20online%20offshore%20final.pdf#page=7) |
| Air University | PK | Campus portal | Unavailable | not-verified | [Source 1](https://au.edu.pk/AU_Documents/Orientation_Booklet_Revised5.pdf#page=12) |
| Allama Iqbal Open University | PK | Campus portal | Unavailable | not-verified | [Source 1](https://aaghi.aiou.edu.pk/resources/student_manual.pdf#page=39) |
| Bahria University | PK | Campus portal | Unavailable | not-verified | [Source 1](https://www.bahria.edu.pk/page/PageTemplate4?pageContentId=4769&websiteId=11) |
| COMSATS University Islamabad | PK | Campus portal | Unavailable | not-verified | [Source 1](https://cmsdemo.vcomsats.edu.pk/Default.aspx) |
| FAST National University of Computer and Emerging Sciences | PK | Sakai | Calendar link | calendar-conditional | [Source 1](https://nu.edu.pk/public/downloads/Faculty.Handbook-2023.pdf) |
| Ghulam Ishaq Khan Institute | PK | Campus portal | Unavailable | not-verified | [Source 1](https://ustp-lms.giki.edu.pk/) |
| Institute of Business Administration Karachi | PK | Sakai | Calendar link | calendar-conditional | [Source 1](https://iba.edu.pk/News/student-handbook2025-26.pdf) |
| Institute of Business Management | PK | Moodle | Sign-in, Calendar link | mobile-app-confirmed | [Source 1](https://iobm.edu.pk), [Source 2](https://lms.iobm.edu.pk/moodle/login/index.php) |
| Institute of Space Technology | PK | Moodle | Sign-in, Calendar link | mobile-app-confirmed | [Source 1](https://lms.ist.edu.pk), [Source 2](https://www.ist.edu.pk/) |
| Lahore University of Management Sciences | PK | Sakai | Calendar link | calendar-documented | [Source 1](https://sbasse.lums.edu.pk/sites/default/files/2025-10/Undergraduate%20Student%20Handbook%202025-2026.pdf), [Source 2](https://lms.lums.edu.pk/portal/help/TOCDisplay/content.hlp?docId=howdoicustomizemycalendardisplay) |
| National University of Modern Languages (FAH and FEC) | PK | Moodle | Sign-in, Calendar link | mobile-app-confirmed | [Source 1](https://numl.edu.pk/lms), [Source 2](https://lms2.numl.edu.pk/login/index.php) |
| National University of Modern Languages (FMS, FSS and FOL) | PK | Moodle | Sign-in, Calendar link | mobile-app-confirmed | [Source 1](https://numl.edu.pk/lms), [Source 2](https://lms1.numl.edu.pk/login/index.php) |
| National University of Modern Languages (Regional campuses) | PK | Moodle | Sign-in, Calendar link | mobile-app-confirmed | [Source 1](https://numl.edu.pk/lms), [Source 2](https://lms3.numl.edu.pk/login/index.php) |
| National University of Sciences and Technology | PK | Moodle | Unavailable | not-verified | [Source 1](https://www.lms.nust.edu.pk/lmsteam/Getting_started_with_LMS.pdf), [Source 2](https://nust.edu.pk/students/) |
| Riphah International University | PK | Moellim (Moodle) | Sign-in, Calendar link, Existing token | existing-connector | [Source 1](https://moellim.riphah.edu.pk) |
| Shaheed Zulfikar Ali Bhutto Institute of Science and Technology | PK | Campus portal | Unavailable | not-verified | [Source 1](https://zablis.szabist.edu.pk/) |
| University of Engineering and Technology Lahore | PK | Campus portal | Unavailable | not-verified | [Source 1](https://lms.uet.edu.pk/__test.php) |
| Virtual University of Pakistan | PK | Campus portal | Unavailable | not-verified | [Source 1](https://www.vu.edu.pk/vss/Pages/LMS.aspx) |
| KTH Royal Institute of Technology | SE | Canvas | Calendar link | platform-confirmed | [Source 1](https://www.kth.se/en/student/it/learning-platforms/canvas-faq-1.792821) |
| Lund University | SE | Canvas | Calendar link | platform-confirmed | [Source 1](https://www.graduateschool.sam.lu.se/sites/graduateschool.prodwebb8.lu.se/files/2020-08/SH2020.pdf#page=35) |
| Uppsala University | SE | Canvas | Calendar link | platform-confirmed | [Source 1](https://www.uu.se/en/students/it-for-students/services-for-students/studium) |
| National University of Singapore | SG | Canvas | Calendar link | calendar-documented | [Source 1](https://nus.atlassian.net/wiki/spaces/canvasinstructor/pages/187367977/Subscribe+to+the+Calendar+feed+using+Google+Calendar), [Source 2](https://csi.nus.edu.sg/training-program/graduate-program/for-current-graduates/useful-links/) |
| Brown University | US | Canvas | Calendar link | platform-confirmed | [Source 1](https://medical.brown.edu/information-current-students) |
| Columbia University | US | Canvas | Calendar link | platform-confirmed | [Source 1](https://courseworks2.columbia.edu/doc/api/account_calendars.html) |
| Cornell University | US | Canvas | Calendar link | platform-confirmed | [Source 1](https://learn.canvas.cornell.edu/canvas-login-issues/) |
| Duke University | US | Canvas | Calendar link | platform-confirmed | [Source 1](https://sites.duke.edu/daytimembapolicies/files/2023/08/Accessible-Technology-%40-Fuqua-Guide-2023-1.pdf#page=2) |
| Georgetown University | US | Canvas | Calendar link | platform-confirmed | [Source 1](https://uis.georgetown.edu/system-status/) |
| Georgia Institute of Technology | US | Canvas | Calendar link | platform-confirmed | [Source 1](https://omscs.gatech.edu/sites/default/files/documents/2024/Syllabi-CS%207470%202024-1.pdf#page=4) |
| Harvard University | US | Canvas | Calendar link | platform-confirmed | [Source 1](https://canvas.gse.harvard.edu/) |
| Massachusetts Institute of Technology | US | Canvas | Calendar link | platform-confirmed | [Source 1](https://mitsloanedtech.mit.edu/tools/canvas/) |
| Northwestern University | US | Canvas | Calendar link | platform-confirmed | [Source 1](https://www.it.northwestern.edu/departments/it-services-support/teaching/canvas-onboarding-for-students.html) |
| Pennsylvania State University | US | Canvas | Calendar link | platform-confirmed | [Source 1](https://courses.ems.psu.edu/library/node/735) |
| Princeton University | US | Canvas | Calendar link | platform-confirmed | [Source 1](https://canvas.princeton.edu/learning-canvas) |
| Rice University | US | Canvas | Calendar link | platform-confirmed | [Source 1](https://library.rice.edu/sites/default/files/guides/Tutorial%20Leganto%20-%20Faculty%20.pdf#page=2) |
| Rutgers University | US | Canvas | Calendar link | calendar-documented | [Source 1](https://canvas.rutgers.edu/students/getting-started-in-canvas-students/), [Source 2](https://canvas.rutgers.edu/students/getting-started-in-canvas-students/) |
| Stanford University | US | Canvas | Calendar link | calendar-documented | [Source 1](https://gocanvas.stanford.edu/first-steps-students), [Source 2](https://gocanvas.stanford.edu/news/instructure-canvas-nationwide-cybersecurity-incident) |
| University of California Berkeley | US | Canvas | Calendar link | platform-confirmed | [Source 1](https://teaching.berkeley.edu/news/notice-canvas-security-incident) |
| University of California Davis | US | Canvas | Calendar link | platform-confirmed | [Source 1](https://security.ucdavis.edu/technews/uc-davis-canvas-login-changes-coming-12-1) |
| University of California Irvine | US | Canvas | Calendar link | platform-confirmed | [Source 1](https://canvas.eee.uci.edu/doc/api/account_calendars.html) |
| University of California Los Angeles | US | Canvas | Calendar link | platform-confirmed | [Source 1](https://espa.unex.ucla.edu/student-resources) |
| University of California San Diego | US | Canvas | Calendar link | platform-confirmed | [Source 1](https://students.ucsd.edu/campus-services/technology/computers/index.html) |
| University of Illinois Urbana-Champaign | US | Canvas | Calendar link | platform-confirmed | [Source 1](https://online.illinois.edu/wp-content/uploads/2026/02/canvas-lms-information.pdf#page=1) |
| University of Michigan | US | Canvas | Calendar link | calendar-documented | [Source 1](https://its.umich.edu/academics-research/teaching-learning/canvas/students), [Source 2](https://safecomputing.umich.edu/security-alerts/instructure-canvas-security-incident) |
| University of Pennsylvania | US | Canvas | Calendar link | calendar-documented | [Source 1](https://support.wharton.upenn.edu/help/calendar-and-appointments), [Source 2](https://support.wharton.upenn.edu/help/access-and-course-sites) |
| University of Texas at Austin | US | Canvas | Calendar link | platform-confirmed | [Source 1](https://tech.utexas.edu/services-tools/canvas) |
| University of Washington | US | Canvas | Calendar link | platform-confirmed | [Source 1](https://uwconnect.uw.edu/it?id=kb_article_view&sysparm_article=KB0034496) |
| University of Wisconsin Madison | US | Canvas | Calendar link | platform-confirmed | [Source 1](https://kb.wisc.edu/101518) |
| Yale University | US | Canvas | Calendar link | calendar-documented | [Source 1](https://help.canvas.yale.edu/a/916297-calendar-vendor-guides), [Source 2](https://canvas.yale.edu/canvas-administration) |
| Other Canvas university | ZZ | Canvas | Calendar link | feed-validation-required | [Source 1](https://community.instructure.com/en/instructure/kb/articles/662804-how-do-i-view-the-calendar-ical-feed-to-import-and-subscribe-to-an-external-calendar) |
