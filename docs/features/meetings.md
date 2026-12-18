# Room meetings

## Starting and joining

Members can start a meeting in a project room. In a university room, the room owner or an admin starts it. Active, unsuspended room members can join. There is one active meeting per room, with up to eight participants. The host, owner or a room admin can end it for everyone. Leaving keeps the call open for anyone still in it. When the last participant leaves, the meeting ends automatically, even if that participant is a regular member. After leaving or when the meeting ends, you go straight to the room’s usual opening page.

The lobby shows your avatar and device status before you join. The camera and microphone stay off until you turn them on in the call. While a meeting is live, **Join meeting** shows up in place of **Start meeting**. The count represents distinct participants, even when a member has two tabs open. Up to three profile avatars appear beside the count. The room's navigation, lobby illustration and controls follow your color and appearance settings.

Starting a meeting creates an in-app alert for eligible room members. Device push also depends on the user's preferences, a registered subscription and browser permission. The meeting has to remain active for a queued push to be sent.

## In the call

- Join with camera and microphone off, then enable them when needed. The browser asks for permission. Where supported, choose the input device, switch cameras or share your screen.
- Start in the grid. Pin a tile or choose **More options** and **Speaker focus** to keep one person in view. Unpin to return to the grid. Participants, chat, meeting details and tools are on the bottom bar.
- Raise your hand with the hand button or H in the call. Other participants hear a short chime once and see a hand on your tile. Lowering your hand or reconnecting does not repeat the sound. If your browser blocks audio, select **Enable call audio**.
- A brief signaling interruption can reconnect the same tab for up to 12 seconds without tearing down healthy media. If your microphone or camera track ends unexpectedly, Compose tries to restore it up to three times. Turn the device off to cancel. Screen sharing always requires a fresh action.
- Open the meeting whiteboard for temporary work. Present a room whiteboard where room access allows it. Visual Board and Tasks use normal room permissions and storage.

## What survives a restart

Socket.IO handles signaling and WebRTC carries media between browsers, with TURN relay when configured and needed. Participant connections, meeting chat and the meeting whiteboard live in the Flask process. Ending the meeting or restarting that process clears them. An active meeting record can still be available after a restart until it ends or reaches its eight-hour expiry. Edits saved to room tools survive according to their normal storage rules.

[Deployment settings](../operations/deployment.md#room-meetings) · [Meeting verification](../testing/README.md#meetings)
