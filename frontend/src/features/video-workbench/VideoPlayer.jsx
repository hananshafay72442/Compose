import { useEffect, useId, useRef, useState } from "react";
import Youtube from "react-youtube";

import ControlBar from "./ControlBar";
import VideoThumbnail from "./VideoThumbnail";

// controls: 0 hides YouTube's own controls so the workbench draws its own bar,
// including markers for timestamped notes.
const opts = {
  width: "100%",
  height: "100%",
  playerVars: {
    autoplay: 1,
    controls: 0,
    rel: 0,
    modestbranding: 1,
    playsinline: 1,
    disablekb: 1,
  },
};

export default function VideoPlayer({
  playerRef,
  notes,
  currentTime,
  duration,
  activeNoteIds,
  recording,
  onTime,
  onDuration,
  onSeek,
}) {
  const boxRef = useRef(null);
  const privacyId = useId();
  const videoId = recording.external_id;
  const title = recording.title || "Shared YouTube video";
  const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
  const [allowedVideo, setAllowedVideo] = useState(null);
  const [error, setError] = useState("");
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isFull, setIsFull] = useState(false);
  const [ready,setReady]=useState(false);
  const [volume,setVolume]=useState(100);
  const [rate,setRate]=useState(1);
  const [rates,setRates]=useState([1]);

  // Read the player's current time a few times per second.
  useEffect(() => {
    if (!videoId || allowedVideo !== videoId) return undefined;
    const timer = setInterval(() => {
      const player = playerRef.current;
      if (player?.getCurrentTime) onTime(player.getCurrentTime());
    }, 250);
    return () => clearInterval(timer);
  }, [allowedVideo, videoId, playerRef, onTime]);

  // Keep isFull in sync (also covers the Esc key).
  useEffect(() => {
    const onChange = () => setIsFull(document.fullscreenElement === boxRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  function onPlayerReady(event) {
    playerRef.current = event.target;
    const length = event.target.getDuration();
    onDuration(length);
    if (currentTime > 0) event.target.seekTo(length ? Math.min(currentTime, length) : currentTime, true);
    setIsMuted(event.target.isMuted());
    setReady(true);
    setVolume(event.target.getVolume());
    const available=event.target.getAvailablePlaybackRates();
    setRates(available?.length?available:[1]);
    setRate(event.target.getPlaybackRate());
  }

  function onStateChange(event) {
    // 1 = playing; paused, ended and buffering count as not playing.
    setIsPlaying(event.data === 1);
    const player = playerRef.current;
    if (player?.getDuration) onDuration(player.getDuration());
  }

  function onPlayerError() {
    setReady(false);playerRef.current=null;
    setError("This video can't be played (private or embedding is blocked).");
  }

  function togglePlay() {
    const player = playerRef.current;
    if (!player) return;
    if (isPlaying) player.pauseVideo();
    else player.playVideo();
  }

  function toggleMute() {
    const player = playerRef.current;
    if (!player) return;
    if (player.isMuted()) {
      player.unMute();
      setIsMuted(false);
    } else {
      player.mute();
      setIsMuted(true);
    }
  }

  function changeVolume(value){const player=playerRef.current;if(!player)return;player.setVolume(value);setVolume(value);if(value>0&&player.isMuted()){player.unMute();setIsMuted(false);}}
  function changeRate(value){if(rates.includes(value)&&playerRef.current)playerRef.current.setPlaybackRate(value);}

  async function toggleFull() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (boxRef.current?.requestFullscreen) await boxRef.current.requestFullscreen();
      else setError("Fullscreen is unavailable in this browser.");
    } catch { setError("Fullscreen could not be opened. You can keep watching here."); }
  }

  return (
    <section className="wb-card wb-player-card" aria-label="Video player">
      {error && (
        <p className="wb-inline-error" role="alert">
          {error}
        </p>
      )}

      {videoId && allowedVideo !== videoId ? <div className="wb-video-preview">
        <VideoThumbnail recordingId={recording.id} />
        <button type="button" className="wb-preview-play" aria-label={`Play ${title}`}
          aria-describedby={privacyId} onClick={() => setAllowedVideo(videoId)}>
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
        <a className="wb-watch-link" href={watchUrl} target="_blank" rel="noopener noreferrer">
          <svg width="19" height="14" viewBox="0 0 20 14" aria-hidden="true">
            <rect width="20" height="14" rx="4" fill="currentColor" /><path d="m8 4 5 3-5 3Z" fill="#1d1d24" />
          </svg>
          Watch on YouTube
        </a>
      </div> : videoId ? (
        <div ref={boxRef} className={`wb-video-shell${isFull ? " is-fullscreen" : ""}`}>
          <div className="wb-video-frame">
            <Youtube
              videoId={videoId}
              title={`${title} on YouTube`}
              opts={opts}
              className="wb-youtube"
              iframeClassName="wb-youtube-frame"
              onReady={onPlayerReady}
              onStateChange={onStateChange}
              onPlaybackRateChange={event=>setRate(event.data)}
              onError={onPlayerError}
            />
          </div>

          <ControlBar
            notes={notes}
            currentTime={currentTime}
            duration={duration}
            activeNoteIds={activeNoteIds}
            isPlaying={isPlaying}
            isMuted={isMuted}
            isFull={isFull}
            ready={ready} volume={volume} rate={rate} rates={rates}
            onVolume={changeVolume} onRate={changeRate}
            onTogglePlay={togglePlay}
            onToggleMute={toggleMute}
            onToggleFull={toggleFull}
            onSeek={onSeek}
          />

          <a className="wb-player-source" href={watchUrl} target="_blank" rel="noopener noreferrer">Watch on YouTube</a>
        </div>
      ) : (
        <p className="wb-hint">Video unavailable.</p>
      )}
    </section>
  );
}
