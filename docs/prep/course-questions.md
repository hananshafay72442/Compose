# Software Engineering course viva questions

[Process models](#process-models) · [Agile and development activities](#agile-and-development-activities) · [Requirements](#requirements-engineering-and-modeling) · [Design](#design-and-architecture) · [Testing](#software-testing) · [AI](#ai-in-software-engineering) · [Lecture references](#lecture-references)

## Process models

### 1. Why did you build Compose iteratively and incrementally? Why not Waterfall if you already had written requirements?

**The case for Waterfall.** We already knew Compose needed accounts, rooms and collaboration tools. If those requirements and their acceptance criteria had been stable, Waterfall would have given us clear milestones for reviewing requirements, design, implementation and testing. That structure would have made it easier to agree up front on what the team had to deliver.

**Viva answer.** “The requirements gave us a starting scope. We could make accounts and rooms usable first, then add useful capabilities such as chat, shared documents and meetings. That was incremental development. We also improved features after trying them. For example, we added QR joining, then changed the existing invitation dialog to show the code by default. That was an iteration. Under Waterfall, learning about those details late could send us back through requirements, design and testing. Our approach brought feedback earlier, but it also meant retesting existing room behavior as each new feature came in.”

[Compose timeline](timeline.md) · [QR follow-up commit](https://github.com/hananshafay72442/Compose/commit/145fb87a730ef2898ea6ec0dd77cdb7f3d684e73)

### 2. Room meetings introduced real-time audio and video. Why didn’t that risk justify using Spiral for all of Compose?

**Viva answer.** “Spiral would have made sense if Compose depended on reliable live calls from day one. Each cycle could tackle the most serious risk before committing to more design or development. But students could already use rooms, chat and shared documents before we added meetings. We could work on the meeting risk within that increment without holding up the other tools. For meetings, I’d test the connection between two real devices on separate networks early, because joining a room successfully tells us little about whether both people can hear each other. If calls became the main reason people used Compose, that risk would have a much bigger influence on the overall plan.”

[Compose timeline](timeline.md) · [Meeting release checks](../testing/README.md#meetings)

## Agile and development activities

### 3. A Compose room owner asks for meeting reactions while students report failed audio. Why not deliver both in the next iteration?

**Viva answer.** “Delivering both makes sense if the requests are small and we have time to test both. Failed audio can block the entire meeting, and the cause can differ between devices and networks. I’d first reproduce it with two people on separate networks and ask the stakeholder whether the new feature has a deadline that changes its priority. I’d agree on what we can finish and verify, then update the backlog and the meeting acceptance criteria. The backlog records the decision, the test case defines success, and a working build gives users something they can evaluate. Short cycles support Agile when that feedback changes what we do next.”

## Requirements engineering and modeling

### 4. Could a Compose developer and tester work from “students should be able to join rooms quickly and safely”?

**Viva answer.** “It gives the business goal, which is easier onboarding while keeping room access controlled. I’d watch a student open an invite on a phone and ask room owners when they need to pause joining or require approval. The user requirement is that an invited student can reach the correct room from their phone. A functional system requirement is that the invite opens the join flow and the server enforces the room’s current admission rules. For ‘quickly,’ an example usability target is that at least 9 out of 10 signed-in first-time testers join an open room within 30 seconds of opening the invite, using a test group that includes Android and iPhone. I’d agree on the target and the test conditions before using it for release.”

### 5. If a student scans a valid Compose invite QR code after the owner pauses joining, should the earlier invitation still grant access?

**Viva answer.** “Honouring an earlier invitation would be reasonable if the room promised guaranteed admission to everyone it invited. In Compose, the rule is that the room can pause new joins. The actor is the invited student. In the main use-case flow, a signed-in student opens the invite and joins if the room is open and approval is unnecessary. If approval is required, admission waits for an admin. If joining is paused, a new member gets a refusal and no membership is created. I’d check both QR and link against those outcomes, since they lead into the same join flow. That verifies the rule. Watching students and owners use those outcomes would help validate that the policy meets their needs.”

[Room join endpoint](../../backend/app/rooms/routes.py)

## Design and architecture

### 6. Why did Compose use peer-to-peer WebRTC for meetings? When would a central media server be a better choice?

**Viva answer.** “With a central media server such as a selective forwarding unit (SFU), each browser sends its media to one server, which forwards it to the other participants. That matters as group calls grow. Compose caps calls at eight people. Its Socket.IO layer handles signaling, and WebRTC carries audio and video between browsers, with TURN available for a connection that needs a relay. Direct connections can reduce media traffic through our infrastructure. The cost is that a participant can end up sending copies to several peers, which puts pressure on their upload connection. I’d measure audio quality and bandwidth near the room limit on realistic networks. If group calls regularly struggled under those conditions, I’d revisit the decision.”

[Compose meeting architecture](../features/meetings.md)

### 7. Why add permission profiles when Compose already has Owner, Admin and Member roles?

**Viva answer.** “A new role would be simpler if the same fixed set of privileges applied across every room. A room owner may just want one student to upload files without giving them admin powers. A permission profile lets the room delegate a specific capability while the role keeps governing responsibilities like administration or ownership transfer. The backend evaluates the room settings, profile and member overrides, then enforces hard blocks such as suspension. Keeping that evaluation in one place reduces the coupling between UI features and authorization rules. Profiles add combinations to test. I’d check that an upload grant works for an eligible member and that the same grant still denies writes while the member is suspended.”

[Permission policy and regression coverage](../features/room-permissions.md)

## Software testing

### 8. Compose’s meeting tests pass and two users can join. What evidence would convince you that the audio actually works?

**Viva answer.** “A unit test can check a permission helper and a component test can check admission through the meeting endpoint. Those results tell me the app can let the right people in. To check audio at system level, I’d use two real devices on separate networks, speak in both directions and confirm each user hears the other. I’d also test a network setup that needs TURN and verify that the browser selected a relay connection. The audio check is black-box because I’m testing the expected behavior from the user’s side. I’d use white-box tests to exercise known code paths, such as reconnect handling. I’d sign off on the device and network conditions we actually tested.”

[Compose meeting checks](../testing/README.md#meetings)

### 9. If both Compose whiteboards work in your meeting demo, why still run user acceptance testing?

**Viva answer.** “A developer demo is a useful release check when we have a defined script. It shows what happened with our accounts and the steps we prepared. For acceptance, I’d agree on the outcomes with a room owner. Participants should see each other’s edits during the call. Temporary meeting work should disappear after the call, and edits on an allowed room board should remain available. I’d have a representative group choose and use each board on their own devices. If they keep choosing the wrong board, the demo passed and the user need is still at risk. A beta can uncover this issue in normal use. Acceptance uses the agreed criteria and results to decide whether to approve delivery.”

[Meeting board behavior](../features/meetings.md#in-the-call)

## AI in software engineering

### 10. AI suggests keeping only the most recently saved copy of a Compose shared document. Its tests pass. Would you ship it?

**Viva answer.** “Last-write-wins is simple and can fit a field where a newer value intentionally replaces the old one. In a shared document, two people can make independent edits that should both survive. If the tests only cover one editor, they never exercise that requirement. I’d ask AI to challenge the test cases, then check its suggestions against the collaboration requirements and our Yjs implementation. I’d disconnect one editor, have both edit different paragraphs, then reconnect and verify that both browsers converge and both edits survive reopening. The team owns the decision to release and has to be able to explain what that evidence covers.”

[Compose collaboration tests](../testing/README.md#collaboration-stability)

## Lecture references

| Topic | Uploaded course slides |
| --- | --- |
| Process models and Agile | AI Native SE 3 and SE 4, Sessions A and B, and the consolidated lecture notes |
| Development activities, roles and artifacts | AI Native SE 2, Sessions A and B |
| Requirements engineering and modeling | AI Native SE 5, Sessions A and B, and SE 6, Session A |
| Software design and architecture | SE lectures 09 and 10 |
| Software testing | SE lecture 11 |
| Engineering judgment and AI | AI Native SE 1, Sessions A and B, and the consolidated lecture notes |
