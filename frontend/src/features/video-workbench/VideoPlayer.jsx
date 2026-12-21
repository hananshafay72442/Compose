import { useCallback, useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from "react";
import Youtube from "react-youtube";

import ControlBar from "./ControlBar";
import VideoThumbnail from "./VideoThumbnail";
import { bindPlayerShortcuts } from "./utils/shortcuts";
import { nextRate, playbackRates } from "./utils/speed";

// Compose keeps its annotated timeline next to the embedded player.
const opts = {
  width: "100%",
  height: "100%",
  playerVars: {
    autoplay: 1,
    // Native controls provide the audio track picker and on-video hold gestures.
    controls: 1,
    fs: 0,
    rel: 0,
    playsinline: 1,
  },
};

export default function VideoPlayer({
  playerRef,
  currentTime,
  duration,
  notes,
  activeNoteIds,
  recording,
  cinemaMode,
  onToggleCinema,
  onTime,
  onDuration,
  onSeek,
}) {
  const privacyId = useId();
  const stageRef = useRef(null);
  const pictureRef = useRef(null);
  const idleTimer = useRef(null);
  const videoId = recording.external_id;
  const title = recording.title || "Shared YouTube video";
  const [allowedVideo, setAllowedVideo] = useState(null);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [controlsActive, setControlsActive] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(100);
  const [rate, setRate] = useState(1);
  const [rates, setRates] = useState([1]);
  const [boosting, setBoosting] = useState(false);
  const canStart = allowedVideo !== videoId;

  const revealControls = useCallback(() => {
    setControlsActive(true);
    clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(() => setControlsActive(false), 2500);
  }, []);

  const performShortcut = useEffectEvent(action => {
    const player = playerRef.current;
    if (action === "boost" || action === "pointerBoost") {
      if (!isPlaying || !player) return null;
      const pointer = action === "pointerBoost";
      const previous = pointer ? 1 : player.getPlaybackRate();
      const fast = rates.findLast(value => value > previous && value <= 2);
      if (!fast || (pointer && fast !== 2)) return null;
      player.setPlaybackRate(fast);
      setBoosting(true);
      revealControls();
      return () => {
        if (playerRef.current === player) player.setPlaybackRate(previous);
        setBoosting(false);
      };
    }

    if (action === "fullscreen") toggleFullscreen();
    else if (action === "cinema" && !isFullscreen) onToggleCinema();
    else if (action === "play" && (canStart || ready)) togglePlay();
    else if (!ready || !player) return false;
    else if (action === "mute") toggleMute();
    else if (action === "louder" || action === "quieter") {
      changeVolume(Math.max(0, Math.min(100, volume + (action === "louder" ? 5 : -5))));
    } else if (action === "slower" || action === "faster") {
      const next = nextRate(rates, rate, action === "faster" ? 1 : -1);
      if (next) player.setPlaybackRate(next);
    } else if (typeof action === "number" && duration > 0) {
      onSeek(duration * action);
    } else {
      const offset = { back10: -10, forward10: 10, back5: -5, forward5: 5 }[action];
      if (!offset || !duration) return false;
      onSeek(currentTime + offset);
    }
    revealControls();
    return true;
  });

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const unbind = bindPlayerShortcuts(stage, action => performShortcut(action));
    return () => {
      unbind();
      clearTimeout(idleTimer.current);
    };
  }, [videoId]);

  // Cinema can be limited by either the room width or the available height.
  // Follow the rendered picture, leaving the black side areas free of controls.
  useLayoutEffect(() => {
    const stage = stageRef.current;
    const picture = pictureRef.current;
    if (!cinemaMode || !picture || isFullscreen) return;
    const syncWidth = () => {
      stage.style.setProperty("--wb-picture-width", `${picture.offsetWidth}px`);
    };
    syncWidth();
    const observer = new ResizeObserver(syncWidth);
    observer.observe(picture);
    return () => {
      observer.disconnect();
      stage.style.removeProperty("--wb-picture-width");
    };
  }, [cinemaMode, canStart, isFullscreen]);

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
      // Keep the two volume controls in sync when changed inside YouTube.
      setVolume(player.getVolume());
      setIsMuted(player.isMuted());
      const loaded = player?.getVideoLoadedFraction?.();
      if (Number.isFinite(loaded)) setBuffered(Math.min(1, Math.max(0, loaded)));
    }, 250);
    return () => {
      clearInterval(timer);
      playerRef.current = null;
    };
  }, [allowedVideo, videoId, playerRef, onTime]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    function syncFullscreen() {
      setIsFullscreen(document.fullscreenElement === stage);
    }
    function onTabViewToggle(event) {
      if (event.newState === "closed") {
        stage.removeAttribute("popover");
        setIsFullscreen(false);
      }
    }

    document.addEventListener("fullscreenchange", syncFullscreen);
    stage.addEventListener("toggle", onTabViewToggle);
    return () => {
      document.removeEventListener("fullscreenchange", syncFullscreen);
      stage.removeEventListener("toggle", onTabViewToggle);
    };
  }, []);

  function onPlayerReady(event) {
    playerRef.current = event.target;
    const length = event.target.getDuration();
    onDuration(length);
    setVolume(event.target.getVolume());
    setIsMuted(event.target.isMuted());
    setRates(playbackRates(event.target.getAvailablePlaybackRates()));
    setRate(event.target.getPlaybackRate());
    setReady(true);
    if (currentTime > 0) {
      event.target.seekTo(length ? Math.min(currentTime, length) : currentTime, true);
    }
  }

  function onStateChange(event) {
    setIsPlaying(event.data === 1);
    if (event.data === 1) revealControls();
    // A pointer click on the embedded video sends subsequent keys to the
    // iframe. Return focus to Compose on play/pause, never while editing.
    const stage = stageRef.current;
    if ((event.data === 1 || event.data === 2) && document.documentElement.dataset.inputMode !== "keyboard"
      && document.activeElement === stage?.querySelector(".wb-youtube-frame")) {
      stage.focus({ preventScroll: true });
    }
    onDuration(event.target.getDuration());
  }

  function onPlayerError() {
    playerRef.current = null;
    setReady(false);
    setIsPlaying(false);
    setError("This video can't be played (private or embedding is blocked).");
  }

  function togglePlay() {
    if (canStart) {
      setAllowedVideo(videoId);
      return;
    }
    const player = playerRef.current;
    if (!player) return;
    if (isPlaying) player.pauseVideo();
    else player.playVideo();
  }

  function toggleMute() {
    const player = playerRef.current;
    if (!player) return;
    if (player.isMuted() || volume === 0) {
      player.unMute();
      if (volume === 0) {
        player.setVolume(50);
        setVolume(50);
      }
      setIsMuted(false);
    } else {
      player.mute();
      setIsMuted(true);
    }
  }

  function changeVolume(value) {
    const player = playerRef.current;
    if (!player) return;
    player.setVolume(value);
    setVolume(value);
    if (value > 0 && player.isMuted()) {
      player.unMute();
      setIsMuted(false);
    }
  }

  async function toggleFullscreen() {
    const stage = stageRef.current;
    if (!stage) return;
    if (stage.hasAttribute("popover")) {
      stage.hidePopover();
      return;
    }
    try {
      if (document.fullscreenElement === stage) {
        await document.exitFullscreen();
        return;
      }
      if (document.fullscreenEnabled) {
        await stage.requestFullscreen();
        return;
      }
    } catch {
      if (document.fullscreenElement === stage) return;
    }

    // Some browsers expose the Fullscreen API but reject the request.
    // Fill the tab with the same player so the iframe keeps playing.
    if (!stage.isConnected) return;
    if (!stage.showPopover) {
      setError("Fullscreen is unavailable in this browser.");
      return;
    }
    stage.popover = "auto";
    stage.showPopover();
    stage.focus({ preventScroll: true });
    setIsFullscreen(true);
  }

  return (
    <section className="wb-review-player" aria-label="Video player">
      {error && <p className="wb-inline-error" role="alert">{error}</p>}

      {videoId ? (
        <div
          className="wb-player-stage"
          ref={stageRef}
          tabIndex={-1}
          data-preview={canStart || undefined}
          onPointerOver={revealControls}
          onPointerMove={revealControls}
          onPointerDown={revealControls}
        >
          {allowedVideo !== videoId ? (
            <div className="wb-video-preview" ref={pictureRef}>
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
            <div className="wb-video-frame" ref={pictureRef}>
              <Youtube
                videoId={videoId}
                title={`${title} on YouTube`}
                opts={opts}
                className="wb-youtube"
                iframeClassName="wb-youtube-frame"
                onReady={onPlayerReady}
                onStateChange={onStateChange}
                onPlaybackRateChange={event => setRate(event.data)}
                onError={onPlayerError}
              />
            </div>
          )}
          <ControlBar
            notes={notes}
            currentTime={currentTime}
            duration={duration}
            activeNoteIds={activeNoteIds}
            ready={ready}
            canStart={canStart}
            isPlaying={isPlaying}
            controlsActive={controlsActive || boosting}
            boosting={boosting}
            isMuted={isMuted || volume === 0}
            isFullscreen={isFullscreen}
            cinemaMode={cinemaMode}
            buffered={buffered}
            volume={volume}
            rate={rate}
            rates={rates}
            onSeek={onSeek}
            onVolume={changeVolume}
            onRate={value => playerRef.current?.setPlaybackRate(value)}
            onTogglePlay={togglePlay}
            onToggleMute={toggleMute}
            onToggleCinema={onToggleCinema}
            onToggleFull={toggleFullscreen}
          />
        </div>
      ) : <p className="wb-hint">Video unavailable.</p>}
    </section>
  );
}
