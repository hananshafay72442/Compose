# Room meetings

## Starting and joining

Members can start a meeting in a project room. In a university room, the room owner or an admin starts it. Active, unsuspended room members can join. There is one active meeting per room, with up to eight participants. The host, owner or a room admin can end it. Leaving only disconnects that participant.

Starting a meeting creates an in-app alert for eligible room members. Device push also depends on the user's preferences, a registered subscription and browser permission. The meeting has to remain active for a queued push to be sent.

## In the call

- Join with camera and microphone off, then enable them when needed. The browser asks for permission. Where supported, choose the input device, switch cameras or share your screen.
- Use meeting chat and raise your hand without leaving the call.
- Open the meeting whiteboard for temporary work. Present a room whiteboard where room access allows it. Visual Board and Tasks use normal room permissions and storage.

## What survives a restart

Socket.IO handles signaling and WebRTC carries media between browsers, with TURN relay when configured and needed. Participant connections, meeting chat and the meeting whiteboard live in the Flask process. Ending the meeting or restarting that process clears them. An active meeting record can still be available after a restart until it ends or reaches its eight-hour expiry. Edits saved to room tools survive according to their normal storage rules.

[Deployment settings](../operations/deployment.md#room-meetings) · [Meeting verification](../testing/README.md#meetings)
