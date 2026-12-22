export default function getYoutubeId(link) {
  try {
    const url = new URL(link);
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    let id;
    if (url.hostname === 'youtu.be') id = url.pathname.slice(1);
    else if (['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname)) {
      id = /^\/(shorts|embed)\//.test(url.pathname) ? url.pathname.split('/')[2] : url.searchParams.get('v');
    }
    return /^[A-Za-z0-9_-]{11}$/.test(id || '') ? id : null;
  } catch { return null; }
}

export const DEFAULT_VOLUME = 25;

// Set a ceiling before playback so a quieter or muted player stays that way.
export function startYouTubePlayback(player, startTime) {
  const volume = player.getVolume();
  player.setVolume(Number.isFinite(volume) ? Math.min(volume, DEFAULT_VOLUME) : DEFAULT_VOLUME);
  if (startTime > 0) player.seekTo(startTime, true);
  player.playVideo();
}
