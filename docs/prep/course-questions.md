# Software Engineering course viva questions

[Process models](#process-models) · [Activities and artifacts](#activities-and-artifacts) · [Agile](#agile) · [Requirements](#requirements-engineering) · [Modeling](#requirements-modeling) · [Design](#design-and-architecture) · [Testing](#software-testing) · [AI](#ai-in-software-engineering) · [Lecture references](#lecture-references)

## Process models

### 1. What is a software development process model, and which one best describes how you built Compose?

A process model describes how a team organizes requirements, design, implementation, testing and delivery. It says which activities happen in sequence, which repeat, and when the team checks its work.

**Compose was built iteratively and incrementally.** We started with accounts and rooms, then added features such as group chat, shared documents and meetings. Those additions were increments. We also went back to improve existing features. For example, we added invite QR codes, then revised them to show by default and changed the logo backing. That was an iteration. Building in increments gave us something usable early, and iterating let us improve it after trying it. The order and refinements are visible in [the project timeline](timeline.md) and [the QR follow-up commit](https://github.com/hananshafay72442/Compose/commit/145fb87a730ef2898ea6ec0dd77cdb7f3d684e73).

### 2. How do Waterfall, iterative, incremental and Spiral development differ?

| Approach | What drives the work | When it fits | Trade-off |
| --- | --- | --- | --- |
| Waterfall | Progress through relatively distinct stages, from requirements to deployment | Requirements are stable and the team needs clear milestones | Late changes can reopen several stages, and feedback on working software can arrive late |
| Iterative | Revisit a feature through cycles of planning, building, evaluation and improvement | The team needs feedback to learn what works | Rework can grow if the team has no clear goal for each cycle |
| Incremental | Add useful capabilities in successive pieces | Users need part of the system early | Each addition needs to work with what already exists |
| Spiral | In each cycle, plan, assess the biggest risks, develop or prototype, then evaluate | A failure would be costly or a critical technology is uncertain | Risk analysis and prototypes take time and expertise |

### 3. Does building a feature in two versions make it incremental?

It depends on what changed. Adding QR joining to an existing room invite flow adds a capability, so that is an increment. Making the existing QR code visible by default improves the same capability, so that is an iteration. A release can contain both kinds of work.

### 4. Which approach would you choose for the airport baggage system in class? What if new scanners are introduced?

I'd use a risk-driven approach. The core requirements are fairly stable, but incorrect baggage tracking can disrupt airport operations. I'd check early that a bag's identity survives handoffs and that repeated or missed scans can be handled. That assumes we can test with representative scanners and operating conditions. It also takes time away from feature work.

If new scanners are announced midway, the next cycle should test their integration before rollout. I would keep formal approval milestones and revise the plan after seeing whether the new devices satisfy the tracking and fallback requirements.

## Activities and artifacts

### 5. What happens between a software idea and a working system?

We understand the problem, define requirements, design the system, implement and test it, deploy it, then maintain and improve it. The same activities can happen in small cycles. If a test reveals an unclear room permission, the team may revisit the requirement before changing the code.

### 6. What is the difference between an activity, a role and an artifact?

An activity is work the team performs. A role is a responsibility someone takes on. An artifact is a work product the team creates or uses. For room joining, clarifying who can join is an activity, the requirements analyst is a role, and a use case or Software Requirements Specification (SRS) is an artifact. The designer, developer and tester may use that same artifact, even if two people cover all those roles.

### 7. A stakeholder asks for appointment cancellation after development starts. Why is that more than a button?

Someone has to decide who can cancel, when cancellation closes, whether the slot opens again and who gets notified. The analyst updates the requirement, the designer revisits the appointment states, the developer implements it, and the tester checks cases such as a request arriving after the cutoff. The team also reviews documentation and schedule impact. A small screen change can alter behavior across several parts of the system.

## Agile

### 8. What makes a process Agile?

The team delivers useful working software in short cycles, reviews it with stakeholders, and adapts the next plan using what it learns. The course emphasizes people and communication, working software, customer collaboration, and responding to change. Short cycles help when the team can get useful feedback. If users are unavailable or scope keeps changing without decisions, short cycles alone accomplish little.

### 9. What would you deliver first in the smart agriculture case?

I'd start with a farm profile and local weather. The farmer can already use them to plan work, and location data gives us a basis for useful alerts. If farmers say they need warning before extreme weather, I'd prioritize those alerts and test whether the warnings arrive early enough to act on. Irrigation recommendations need more input data and validation, so I'd defer them while we learn.

### 10. A stakeholder wants a new feature in the next release. What do you do?

Ask who needs it, what problem it solves, how we would know it works and what else it affects. If a group asks for “better meeting access,” clarify whether the issue is finding the meeting, joining it or getting audio once inside. Choose the smallest useful change and agree what it displaces. Safety-critical or regulated changes may also need sign-off and documented evidence before release.

## Requirements engineering

### 11. What is requirements engineering?

It is the work of discovering, analyzing, specifying and checking what a system must achieve. It repeats as gaps or conflicts emerge. For example, “students need to join rooms easily” gives us a problem to investigate. We still need to understand how students receive an invite and what should happen if they are signed out or the room has paused joining.

### 12. What are business, user and system requirements?

| Level | What it says | Room invitation example |
| --- | --- | --- |
| Business | The outcome the organization or team wants | Reduce the effort it takes to onboard a project group |
| User | A goal an individual needs to achieve | A student can join the correct room from an invite on their phone |
| System | Specific behavior or a constraint the software must satisfy | The room invite displays a scannable QR code that opens the same join flow as the invite link |

### 13. How do functional and non-functional requirements differ?

A functional requirement specifies behavior. For example, Compose shall let a signed-in student join a room using a valid invite when joining is open and approval is unnecessary. A non-functional requirement specifies a quality or constraint. A **sample performance target** would be “95% of room-history requests complete within two seconds with 20 concurrent users on a specified staging setup.” A team would agree on the workload and measure it before claiming it passes.

### 14. Which stakeholders would you talk to first, and how would you elicit requirements?

For QR joining, I'd watch a new member use an invite on a phone and ask a room owner when they need to pause joining. I'd check the current invite flow for rules already in use, then show a prototype to both. Interviews reveal goals, observation shows where users actually struggle, and a prototype helps confirm that we understood the problem.

### 15. What is wrong with “recommend the best courses quickly”?

“Best” could mean satisfying prerequisites, finishing the degree sooner or fitting a student's schedule. “Quickly” gives the tester no threshold or test conditions. I'd ask the student what they value and confirm the mandatory rules with an advisor or registrar. Then I'd specify the filtering and ranking rules, what happens when nothing qualifies, and a separate measurable response-time target.

### 16. Why do you need an SRS or acceptance criteria if you can demonstrate the feature?

A demo shows a path that worked. A specification states the expected behavior, constraints and exceptions so everyone has the same basis for review and testing. For QR joining, a useful acceptance criterion says the code opens the same join flow as the link. Another says a room with joining paused still refuses new members.

### 17. What is the difference between verification and validation?

**Verification** checks conformance to the specification. During requirements review, that includes checking that the specification is clear, consistent and testable. **Validation** checks that the specification and product meet the user's real need. Confirming the QR code opens the correct join flow is verification. Watching new students use the invite successfully on their own phones helps validate that it solves their onboarding problem.

## Requirements modeling

### 18. Who is an actor, and is the Compose database an actor?

An actor is a role outside the system boundary that interacts directly with the system. A student joining a room is an actor. An external identity provider can also be an actor in a login use case. The database is an internal component when the boundary is all of Compose. A department that sets policy can be a stakeholder even if no one from it uses the feature directly.

### 19. Describe the main and alternative flows for joining a room by QR code.

The actor is an invited student. In the main flow, the student scans the displayed code, opens the usual join page, signs in if required, and joins an open room that requires no approval. In an alternative flow, an owner pauses joining after the QR code was shared. The link still identifies the room, but the server refuses the join and creates no membership. If the room is open and requires approval, the request stays pending until an admin acts. Each outcome gives us a test case.

### 20. What are the four views of requirements in the course?

| View | What it answers | Compose example |
| --- | --- | --- |
| User | Who interacts with the system and what do they want? | A room member wants to join an active meeting |
| Behavior | What rules and state changes govern it? | The meeting can admit a member while there is space |
| Information | What data and relationships are needed? | A meeting belongs to a room and has a host and an expiry |
| Interaction | What exchanges happen and in what order? | The client requests admission and the server checks membership before joining the call |

### 21. What do you do if a use case exposes a conflict in the requirements?

Take “anyone with the link can join” and “owners can pause joining.” The modeling exercise forces us to ask which rule takes precedence. Confirm the policy with the owner and update the requirement so paused rooms reject new joins through both the link and QR code. Then update the use case and its tests to match.

## Design and architecture

### 22. How does architectural design differ from detailed design?

Architecture defines the major parts, their responsibilities and how they communicate. Compose separates the browser UI, the Flask API, durable storage and document collaboration. Detailed design defines what happens inside a part, such as the fields of a membership record, the server's join checks and the response when joining is paused. [Compose architecture](../architecture.md)

### 23. What is the 4+1 architectural view model?

| View | Question it answers | Compose example |
| --- | --- | --- |
| Logical | What are the key abstractions? | User, Room, Membership and Document |
| Process | What interacts at runtime? | Browser requests, Flask API checks and live collaboration updates |
| Development | How is the code organized? | Frontend features, backend modules and collaboration code |
| Physical | Where do parts run? | Users' browsers, the Railway application and the hosted database |
| Scenarios (+1) | How do the views fit a real use case? | Two room members open a shared document and edit it together |

### 24. What are modularity, cohesion and coupling?

Modularity divides software into parts with defined responsibilities. Cohesion is how closely the responsibilities inside one part belong together. Coupling is how much separate parts depend on each other. In Compose, the room authorization code can own the membership checks. A new QR presentation can use the same join flow without duplicating those checks across UI components.

### 25. How do abstraction, information hiding and separation of concerns improve a design?

Abstraction exposes the behavior another component needs. Information hiding keeps implementation details behind the interface. Separation of concerns assigns the UI, authorization and storage distinct responsibilities. For example, the chat UI requests an attachment download through an API. The backend decides how to read the bytes, whether from a legacy local file or newer database chunks. The browser only needs the download response.

### 26. What is the difference between a subsystem and a module?

A subsystem provides a distinct part of the product's behavior and can be reasoned about as a system in its own right. Document collaboration is an example. It maintains live editing sessions and persisted document state. A module is a smaller code unit with a defined responsibility. The module that validates or persists document updates is one part of that subsystem.

### 27. What would a DFD, a structure chart and object-oriented design show about the same upload feature?

A **data flow diagram (DFD)** shows data moving between an external actor, processes and stores. It could show a member sending a file, validation and storage of the file and its metadata. A **structure chart** shows which functions call other functions, such as validating the upload and writing file chunks. **Object-oriented design** describes cooperating objects with state and operations, such as a Message referring to an Attachment.

### 28. What does an ERD show? Model Compose rooms and members.

An entity-relationship diagram (ERD) shows what data is stored and how records relate. A user can join many rooms, and a room can contain many users. A Membership entity links User and Room, holds the member's role, and makes the user-room pair unique. It gives us a place to enforce one membership per pair and query a user's rooms.

### 29. Give an architecture decision in Compose and explain the trade-off.

Compose uses WebRTC for call media, with Socket.IO coordinating the connection. Direct peer connections can avoid sending every call's audio and video through the web app. Some networks still need a TURN relay, and peer-to-peer calls get more demanding as the number of participants grows. I would test with participants on different networks because a successful call on one Wi-Fi connection does not cover that risk. [Room meetings](../features/meetings.md) · [Meeting checks](../testing/README.md#meetings)

## Software testing

### 30. How are inspections and testing complementary?

An inspection reviews code, requirements or designs without executing the system. It can catch a missing permission check or an ambiguous requirement. Testing runs the software and observes what happens. It can show that an actual join is refused or that a phone struggles to scan the QR code. Running the software is also necessary to measure properties like latency.

### 31. What is the difference between black-box and white-box testing?

In a black-box test, I'd scan an invite for a paused room and check that joining is refused, using the documented behavior to choose the test. In a white-box test, I'd read the permission logic and choose inputs that exercise the paused-room branch and the existing-member branch. The difference is what we used to design the test, even if both tests send the same kind of request.

### 32. What are unit, component and system tests?

A unit test exercises a small unit in isolation, such as a permission helper. A component test exercises cooperating units through a component interface, such as the join endpoint and its data-access code using a test database. A system test exercises the integrated product, such as scanning the displayed code on a phone and verifying the student reaches the right room after sign-in.

### 33. How do development, release and user testing differ?

Development testing helps the team find defects while building the product. Release testing checks whether a complete candidate meets the specification and required quality before it goes out. The lecture describes a separate test team for that stage. User testing brings in actual users and conditions the developers may not reproduce, such as students joining from their own devices across different networks.

### 34. What are alpha, beta and acceptance testing?

In **alpha**, users work with the development team in a controlled setting. In **beta**, selected users try a release in their normal environment and report problems. In **acceptance testing**, the customer uses agreed criteria and recorded results to decide whether to accept the system. For a student group, that might include joining by invite, working on a document together, and confirming that a removed member loses access.

### 35. How do you run acceptance testing?

Agree on acceptance criteria with the customer. Plan the test and derive cases from the criteria, then run them and record the results. Discuss failures or gaps with the customer. For example, if a student group can join from laptops but scanning fails on their phones, review that result against the agreed mobile criterion before they decide whether the release is acceptable.

### 36. How would you turn a requirement into an actual test?

Give the test a setup, input or action, and expected outcome. For paused joining, the setup is a room with joining paused and an account that has never joined it. Scan or open a valid invite with that account. Expect a refusal and no membership row. Include the open-room case as a control so a broken join flow cannot pass by rejecting everyone.

### 37. What does a passing automated test tell you about real meetings?

It gives evidence for the behavior and conditions the test covers. Compose has regression checks for admission, permission revocation and reconnect behavior. To assess audio, I'd have two users join on different devices and networks and verify that both can hear, including a network that needs relay. A passing signaling test alone leaves those media conditions untested. [Compose testing guide](../testing/README.md#meetings)

## AI in software engineering

### 38. If AI can generate code, why do we still need software engineers?

Someone has to understand the problem, resolve competing needs, choose a design, verify behavior and take responsibility for the release. AI could draft the QR UI or suggest tests. The team still has to decide that a closed room refuses new members and check that both invite paths enforce that decision.

### 39. How should you use AI to help with a process choice or requirements model?

Make your own first pass. Ask AI to challenge it with questions about assumptions, missing actors, failure cases or trade-offs. For the airport case, it could ask whether the new scanner can be tested before rollout. Check each suggestion against the actual constraints, revise the analysis where appropriate, and explain why you made the final choice.

### 40. What if AI suggests a convincing solution based on a rule no stakeholder agreed to?

Treat that rule as a question to resolve. If AI assumes everyone who scans an invite can join immediately, check the agreed policy and consider paused rooms and signed-out users. Update the requirement before using the suggestion, then derive tests from the agreed rule. The engineer owns the decision and the evidence for it.

## Lecture references

| Topic | Uploaded course slides |
| --- | --- |
| Engineering judgment and AI | AI Native SE 1, Sessions A and B, and the consolidated lecture notes |
| Development activities, roles and artifacts | AI Native SE 2, Sessions A and B |
| Process models and Agile | AI Native SE 3 and SE 4, Sessions A and B, and the consolidated lecture notes |
| Requirements engineering and modeling | AI Native SE 5, Sessions A and B, and SE 6, Session A |
| Software design and architecture | SE lectures 09 and 10 |
| Software testing | SE lecture 11 |
