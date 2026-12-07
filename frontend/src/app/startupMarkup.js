// Build-time inline artwork. The original C is the first letter of Compose.
export const FACE_DURATION = 450;
export const FACE_STEP = 65;
export const LOCK_START = FACE_DURATION + 2 * FACE_STEP + 20;
export const LOCK_DURATION = 400;
export const LOCK_END = LOCK_START + LOCK_DURATION;
export const LETTER_START = LOCK_END + 60;
export const LETTER_STEP = 80;
export const LETTER_DURATION = 340;
export const FOLD_DURATION = LETTER_START + 5 * LETTER_STEP + LETTER_DURATION;

export function startupMarkup(foldSvg) {
    const faces = foldSvg.match(/<g class="cp-faces">([\s\S]*?)<\/g>/)?.[1];
    if (!faces) throw new Error('Compose startup: missing original logo faces');
    if ((faces.match(/<path\b[^>]*\/>/g) || []).length !== 3) throw new Error('Compose startup: expected three original logo faces');
    const word = foldSvg.match(/<g class="cp-word"[^>]*>([\s\S]*?)<\/g>/)?.[1];
    const letters = word?.match(/<path\b[^>]*\/>/g) || [];
    if (letters.length !== 6) throw new Error('Compose startup: expected six original wordmark letters');
    // Keep the original SVG geometry static inside HTML compositing layers.
    // Percent translations are relative to the original 530 × 180 viewBox,
    // including the wordmark's 1.26 scale. The browser can rasterize each
    // layer once and move its texture instead of repainting SVG paths.
    const svg = content => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="5 -32 530 180" aria-hidden="true" focusable="false">'+content+'</svg>';
    const faceLayers = (faces.match(/<path\b[^>]*\/>/g) || []).map((path,index) =>
        '<div class="cp-startup-layer cp-startup-face cp-startup-face-'+(index+1)+'">'+svg('<g transform="translate(0 3)">'+path+'</g>')+'</div>').join('');
    const glyphs = letters.map((path,index) => '<div class="cp-startup-layer cp-startup-letter" style="--letter-delay:'+ (LETTER_START+index*LETTER_STEP) +'ms">'+svg('<g transform="translate(92 10) scale(1.26)"><g class="cp-word" fill-rule="evenodd">'+path+'</g></g>')+'</div>').join('');
    return `<style>
#compose-startup{display:none}
html[data-compose-starting] #compose-startup{display:grid;position:fixed;inset:0;z-index:2147483646;place-items:center;background:var(--surface,#fff);color:var(--text,#252332);opacity:1}
html[data-theme="dark"][data-compose-starting] #compose-startup{background:var(--surface,#23262d);color:var(--text,#f2eff8)}
#compose-startup{--idle-top:#6452eb;--idle-spine:#332782;--idle-base:#9182f5;--idle-ink:#211d32;--compose-top:var(--brand-top,var(--idle-top));--compose-spine:var(--brand-spine,var(--idle-spine));--compose-base:var(--brand-base,var(--idle-base));--compose-ink:var(--idle-ink)}
html[data-palette="cobalt"] #compose-startup{--idle-top:#245be2;--idle-spine:#153683;--idle-base:#6597ff;--idle-ink:#172c56}
html[data-palette="green"] #compose-startup{--idle-top:#23734f;--idle-spine:#154532;--idle-base:#55a982;--idle-ink:#154532}
html[data-theme="dark"] #compose-startup{--compose-ink:#f2eff8}
#compose-startup .cp-startup-center{position:relative;display:grid;justify-items:center}
#compose-startup .cp-startup-art{position:relative;width:min(82vw,clamp(245px,39vw,450px));aspect-ratio:530/180;isolation:isolate}
#compose-startup .cp-startup-layer,#compose-startup .cp-startup-mark{position:absolute;inset:0}
#compose-startup svg{display:block;width:100%;height:100%;overflow:visible}
#compose-startup .cp-face-1{fill:var(--compose-top)}
#compose-startup .cp-face-2{fill:var(--compose-spine)}
#compose-startup .cp-face-3{fill:var(--compose-base)}
#compose-startup .cp-startup-face-1{--fold-x:${20/530*100}%;--fold-y:${-32/180*100}%;--fold-angle:-12deg;--fold-delay:0ms}
#compose-startup .cp-startup-face-2{--fold-x:${-30/530*100}%;--fold-y:${1/180*100}%;--fold-angle:-10deg;--fold-delay:${FACE_STEP}ms}
#compose-startup .cp-startup-face-3{--fold-x:${23/530*100}%;--fold-y:${34/180*100}%;--fold-angle:12deg;--fold-delay:${2 * FACE_STEP}ms}
html[data-compose-starting] #compose-startup:not([data-ready]) ~ #root{opacity:0}
#compose-startup .cp-word{fill:var(--compose-ink)}
#compose-startup .cp-startup-sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
#compose-startup .cp-startup-recovery{display:none;position:absolute;top:calc(100% + 24px);width:min(90vw,360px);font:14px system-ui,sans-serif;text-align:center;line-height:1.6}
#compose-startup[data-slow] .cp-startup-recovery{display:block}
#compose-startup .cp-startup-recovery a{color:inherit;text-decoration:underline}
html[data-compose-starting] #compose-startup[data-ready]{opacity:0;pointer-events:none;transition:opacity 120ms ease-out}
@media(prefers-reduced-motion:no-preference){
  html[data-compose-starting] #compose-startup:not([data-motion-done]) .cp-startup-mark{will-change:transform;animation:cp-startup-lock ${LOCK_DURATION}ms ${LOCK_START}ms cubic-bezier(.25,.8,.25,1) both}
  html[data-compose-starting] #compose-startup:not([data-motion-done]) .cp-startup-face{will-change:transform,opacity;transform-origin:${45/530*100}% ${86/180*100}%;animation:cp-startup-fold ${FACE_DURATION}ms var(--fold-delay) cubic-bezier(.25,.8,.25,1) both}
  html[data-compose-starting] #compose-startup:not([data-motion-done]) .cp-startup-letter{will-change:transform,opacity;animation:cp-startup-letter ${LETTER_DURATION}ms var(--letter-delay) cubic-bezier(.25,.8,.25,1) both}
  html[data-compose-starting] #compose-startup{will-change:opacity}
}
@keyframes cp-startup-lock{from{transform:translateX(${214/530*100}%)}to{transform:translateX(0)}}
@keyframes cp-startup-fold{from{opacity:.2;transform:translate(var(--fold-x),var(--fold-y)) rotate(var(--fold-angle))}to{opacity:1;transform:none}}
@keyframes cp-startup-letter{from{opacity:0;transform:translateY(${8*1.26/180*100}%)}to{opacity:1;transform:none}}
@media(prefers-reduced-motion:reduce){html[data-compose-starting] #compose-startup[data-ready]{transition:none}}
</style>
<div id="compose-startup">
  <div class="cp-startup-center">
    <div class="cp-startup-art" aria-hidden="true"><div class="cp-startup-mark">${faceLayers}</div>${glyphs}</div>
    <span role="status" class="cp-startup-sr">Loading Compose</span>
    <div class="cp-startup-recovery" role="status">Compose is taking longer to load.<br/><a href="">Try again</a></div>
  </div>
</div>
<script>
  if (document.documentElement.hasAttribute('data-compose-starting')) {
    var cpSplash = document.getElementById('compose-startup');
    cpSplash.dataset.startedAt = String(performance.now());
    cpSplash.addEventListener('animationend', function (event) {
      if (event.animationName === 'cp-startup-letter' && event.target === cpSplash.querySelector('.cp-startup-art > .cp-startup-letter:last-child')) {
        cpSplash.setAttribute('data-motion-done', '');
      }
    });
    setTimeout(function () {
      var splash = document.getElementById('compose-startup');
      if (splash && !splash.hasAttribute('data-ready')) splash.setAttribute('data-slow', '');
    }, 12000);
  }
</script>`;
}
