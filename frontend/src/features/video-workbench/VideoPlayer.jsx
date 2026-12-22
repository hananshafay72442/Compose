import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from "react";
import Youtube from "react-youtube";

import { DEFAULT_VOLUME, startYouTubePlayback } from "./utils/youtube";
import VideoThumbnail from "./VideoThumbnail";
import { bindPlayerShortcuts } from "./utils/shortcuts";
import { nextRate, playbackRates } from "./utils/speed";

const opts = {
  width: "100%",
  height: "100%",
  playerVars: {
    autoplay: 0,
    // Native controls provide the audio track picker and on-video hold gestures.
    controls: 1,
    fs: 1,
    rel: 0,
    playsinline: 1,
  },
};

export default function VideoPlayer({
  playerRef,
  currentTime,
  duration,
  recording,
  cinemaMode,
  onToggleCinema,
  onTime,
  onDuration,
  onSeek,
}) {
  const privacyId = useId();
  const stageRef = useRef(null);
  const videoId = recording.external_id;
  const title = recording.title || "Shared YouTube video";
  const [allowedVideo, setAllowedVideo] = useState(null);
  const [error, setError] = useState("");
  const canStart = allowedVideo !== videoId;

  function togglePlay() {
    if (canStart) {
      setAllowedVideo(videoId);
      return;
    }
    const player = playerRef.current;
    if (!player) return;
    if (player.getPlayerState() === 1) player.pauseVideo();
    else player.playVideo();
  }

  function toggleMute() {
    const player = playerRef.current;
    if (!player) return;
    if (player.getVolume() === 0) changeVolume(DEFAULT_VOLUME);
    else if (player.isMuted()) player.unMute();
    else player.mute();
  }

  function changeVolume(value) {
    const player = playerRef.current;
    if (!player) return;
    player.setVolume(value);
    if (value > 0 && player.isMuted()) player.unMute();
  }

  async function toggleFullscreen() {
    const stage = stageRef.current;
    if (!stage) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await (stage.querySelector("iframe") || stage).requestFullscreen();
    } catch {
      setError("Fullscreen is unavailable in this browser.");
    }
  }

  const performShortcut = useEffectEvent(action => {
    const player = playerRef.current;
    if (action === "boost" || action === "pointerBoost") {
      if (player?.getPlayerState() !== 1) return null;
      const rates = playbackRates(player.getAvailablePlaybackRates());
      const pointer = action === "pointerBoost";
      const previous = pointer ? 1 : player.getPlaybackRate();
      const fast = rates.findLast(value => value > previous && value <= 2);
      if (!fast || (pointer && fast !== 2)) return null;
      player.setPlaybackRate(fast);
      return () => {
        if (playerRef.current === player) player.setPlaybackRate(previous);
      };
    }

    if (action === "fullscreen") toggleFullscreen();
    else if (action === "cinema" && !document.fullscreenElement) onToggleCinema();
    else if (action === "play" && (canStart || player)) togglePlay();
    else if (!player) return false;
    else if (action === "mute") toggleMute();
    else if (action === "louder" || action === "quieter") {
      changeVolume(Math.max(0, Math.min(100, player.getVolume() + (action === "louder" ? 5 : -5))));
    } else if (action === "slower" || action === "faster") {
      const next = nextRate(playbackRates(player.getAvailablePlaybackRates()), player.getPlaybackRate(), action === "faster" ? 1 : -1);
      if (next) player.setPlaybackRate(next);
    } else if (typeof action === "number" && duration > 0) {
      onSeek(duration * action);
    } else {
      const offset = { back10: -10, forward10: 10, back5: -5, forward5: 5 }[action];
      if (!offset || !duration) return false;
      onSeek(currentTime + offset);
    }
    return true;
  });

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    return bindPlayerShortcuts(stage, action => performShortcut(action));
  }, [videoId]);

  useLayoutEffect(() => {
    // The cinema button can be reached after scrolling down in the regular view.
    if (cinemaMode) {
      stageRef.current?.scrollIntoView({ block: "start", behavior: "instant", container: "nearest" });
    }
  }, [cinemaMode]);

  useEffect(() => {
    if (!videoId || allowedVideo !== videoId) return undefined;
    const timer = setInterval(() => {
      const player = playerRef.current;
      if (!player) return;
      onTime(player.getCurrentTime());
    }, 250);
    return () => {
      clearInterval(timer);
      playerRef.current = null;
    };
  }, [allowedVideo, videoId, playerRef, onTime]);

  function onPlayerReady({ target }) {
    playerRef.current = target;
    const length = target.getDuration();
    onDuration(length);
    startYouTubePlayback(target, length ? Math.min(currentTime, length) : currentTime);
  }

  function onStateChange(event) {
    // A pointer click on the embedded video sends subsequent keys to the
    // iframe. Return focus to Compose on play/pause, never while editing.
    const stage = stageRef.current;
    if (!document.fullscreenElement && (event.data === 1 || event.data === 2) && document.documentElement.dataset.inputMode !== "keyboard"
      && document.activeElement === stage?.querySelector(".wb-youtube-frame")) {
      stage.focus({ preventScroll: true });
    }
    onDuration(event.target.getDuration());
  }

  function onPlayerError() {
    playerRef.current = null;
    setError("This video can't be played (private or embedding is blocked).");
  }

  return (
    <section className="wb-review-player" aria-label="Video player">
      {error && <p className="wb-inline-error" role="alert">{error}</p>}

      {videoId ? (
        <div className="wb-player-stage" ref={stageRef} tabIndex={-1}>
          {canStart ? (
            <div className="wb-video-preview">
              <VideoThumbnail recordingId={recording.id} />
              <button
                type="button"
                className="wb-preview-play"
                aria-label={`Play ${title}`}
                aria-describedby={privacyId}
                onClick={() => setAllowedVideo(videoId)}
              >
                <span><svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M8 4.5v15l12-7.5Z" />
                </svg></span>
              </button>
              <details className="wb-preview-privacy">
                <summary aria-label="YouTube privacy information" title="YouTube privacy information">
                  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="8.5" /><path d="M12 11v5m0-8h.01" />
                  </svg>
                </summary>
                <div className="wb-preview-privacy-copy">
                  <p id={privacyId}>Playing connects to YouTube, which may receive your IP address and browser information and use its own storage.</p>
                  <a href="/cookies">Privacy choices</a>
                </div>
              </details>
            </div>
          ) : (
            <div className="wb-video-frame">
              <Youtube
                videoId={videoId}
                title={`${title} on YouTube`}
                opts={opts}
                className="wb-youtube"
                iframeClassName="wb-youtube-frame"
                onReady={onPlayerReady}
                onStateChange={onStateChange}
                onError={onPlayerError}
              />
            </div>
          )}
        </div>
      ) : <p className="wb-hint">Video unavailable.</p>}
    </section>
  );
}
