import { useEffect, useId, useState } from "react";
import Youtube from "react-youtube";

import VideoThumbnail from "./VideoThumbnail";

// YouTube draws and hides its playback controls inside the embedded player.
const opts = {
  width: "100%",
  height: "100%",
  playerVars: {
    autoplay: 1,
    controls: 1,
    rel: 0,
    playsinline: 1,
  },
};

export default function VideoPlayer({
  playerRef,
  currentTime,
  recording,
  cinemaMode,
  onToggleCinema,
  onTime,
  onDuration,
}) {
  const privacyId = useId();
  const videoId = recording.external_id;
  const title = recording.title || "Shared YouTube video";
  const [allowedVideo, setAllowedVideo] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!videoId || allowedVideo !== videoId) return undefined;
    const timer = setInterval(() => {
      const player = playerRef.current;
      if (player?.getCurrentTime) onTime(player.getCurrentTime());
    }, 250);
    return () => {
      clearInterval(timer);
      playerRef.current = null;
    };
  }, [allowedVideo, videoId, playerRef, onTime]);

  function onPlayerReady(event) {
    playerRef.current = event.target;
    const length = event.target.getDuration();
    onDuration(length);
    if (currentTime > 0) {
      event.target.seekTo(length ? Math.min(currentTime, length) : currentTime, true);
    }
  }

  function onStateChange(event) {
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
        <>
          <div className="wb-player-tools">
            <button
              type="button"
              className="wb-icon-button wb-cinema-button"
              aria-label="Cinema mode"
              aria-pressed={cinemaMode}
              title={cinemaMode ? "Exit cinema mode" : "Cinema mode"}
              onClick={onToggleCinema}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <rect x="3" y="6" width="18" height="12" rx="1.5" />
                <path d="M4 9h16M4 15h16" opacity=".5" />
              </svg>
            </button>
          </div>

          {allowedVideo !== videoId ? (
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
        </>
      ) : <p className="wb-hint">Video unavailable.</p>}
    </section>
  );
}
