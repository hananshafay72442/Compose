import { useEffect, useRef, useState } from "react";
import Youtube from "react-youtube";

import ControlBar from "./ControlBar";

// controls: 0 hides YouTube's own controls so the workbench draws its own bar,
// including markers for timestamped notes.
const opts = {
  width: "100%",
  height: "100%",
  playerVars: {
    autoplay: 0,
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
  const videoId = recording.external_id;
  const sourceUrl = recording.source_url;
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
    if (!videoId) return undefined;
    const timer = setInterval(() => {
      const player = playerRef.current;
      if (player?.getCurrentTime) onTime(player.getCurrentTime());
    }, 250);
    return () => clearInterval(timer);
  }, [videoId, playerRef, onTime]);

  // Keep isFull in sync (also covers the Esc key).
  useEffect(() => {
    const onChange = () => setIsFull(document.fullscreenElement === boxRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  function onPlayerReady(event) {
    playerRef.current = event.target;
    onDuration(event.target.getDuration());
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
    <section className="wb-card wb-player-card">
      <div className="wb-player-heading"><div><span className="wb-eyebrow">Recording</span><h3>{recording.title||"Shared video"}</h3></div><span className="wb-version-pill">Version {recording.version}</span></div>

      {error && (
        <p className="wb-inline-error" role="alert">
          {error}
        </p>
      )}

      {videoId && allowedVideo !== videoId ? <div className="wb-video-placeholder">
        <span className="wb-placeholder-play" aria-hidden="true">▶</span><h3>Load the YouTube player?</h3><p>YouTube receives your IP address and browser information when the player loads and may use its own storage. Your notes remain available without loading it.</p>
        <button type="button" className="wb-button wb-button-primary" onClick={() => setAllowedVideo(videoId)}>Load this video</button>
        <a href={`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`} target="_blank" rel="noopener noreferrer">Open on YouTube</a>
        <a href="/cookies">Privacy choices</a>
      </div> : videoId ? (
        <div ref={boxRef} className={`wb-video-shell${isFull ? " is-fullscreen" : ""}`}>
          <div className="wb-video-frame">
            <Youtube
              videoId={videoId}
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

          {recording && (
            <div className="wb-player-meta">
              <span className="wb-version-pill">Version {recording.version}</span>
              <span>{recording.title || "Loaded recording"}</span>
              <span className="wb-source">
                <a href={sourceUrl || recording.source_url || `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`} target="_blank" rel="noopener noreferrer">Open on YouTube</a>
              </span>
            </div>
          )}
        </div>
      ) : (
        <div className="wb-video-placeholder">
          <p>No recording loaded yet.</p>
          <span>
            Paste a YouTube link above. Notes are stored against that video and
            version.
          </span>
        </div>
      )}
    </section>
  );
}
