import { logoSweepMarkup } from '../brand/logo/react/logoSweep.js';

// Build-time only: use the original dashboard logo faces and Prism Sweep
// geometry, not a second hand-drawn mark or a runtime animation library.
export function startupMarkup(foldSvg) {
    const faces = foldSvg.match(/<g class="cp-faces">([\s\S]*?)<\/g>/)?.[1];
    if (!faces) throw new Error('Compose startup: missing original logo faces');
    const paths = Array.from(faces.matchAll(/<path\b[^>]*\bd="([^"]+)"[^>]*\/>/g), ([, d]) => ({d, transform:'translate(0 3)'}));
    if (paths.length !== 3) throw new Error('Compose startup: expected three original logo faces');
    const viewBox = '0 0 100 100';
    const effects = logoSweepMarkup(paths, 'cp-startup', viewBox);
    return `<style>
#compose-startup{display:none}
html[data-compose-starting] #compose-startup{display:grid;position:fixed;inset:0;z-index:2147483646;place-items:center;background:#fff;background:var(--surface,#fff);color:#302664;opacity:1}
html[data-theme="dark"][data-compose-starting] #compose-startup{background:var(--surface,#23262d);color:#ddd8ff}
#compose-startup{--idle-top:#6452eb;--idle-spine:#332782;--idle-base:#9182f5;--compose-top:var(--brand-top,var(--idle-top));--compose-spine:var(--brand-spine,var(--idle-spine));--compose-base:var(--brand-base,var(--idle-base))}
html[data-palette="cobalt"] #compose-startup{--idle-top:#245be2;--idle-spine:#153683;--idle-base:#6597ff}
html[data-palette="green"] #compose-startup{--idle-top:#23734f;--idle-spine:#154532;--idle-base:#55a982}
#compose-startup .cp-startup-center{position:relative;display:grid;justify-items:center}
#compose-startup svg{display:block;width:clamp(94px,28vw,144px);height:auto;overflow:visible}
#compose-startup .cp-face-1{fill:var(--compose-top)}
#compose-startup .cp-face-2{fill:var(--compose-spine)}
#compose-startup .cp-face-3{fill:var(--compose-base)}
#compose-startup .cp-sweep-effects{pointer-events:none}
#compose-startup .cp-sweep-prism{clip-path:inset(0 100% 0 0) view-box}
#compose-startup .cp-sweep-outline,#compose-startup .cp-sweep-beam{opacity:0}
#compose-startup .cp-startup-sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
#compose-startup .cp-startup-recovery{display:none;position:absolute;top:calc(100% + 24px);white-space:nowrap;font:14px system-ui,sans-serif;text-align:center;line-height:1.6}
#compose-startup[data-slow] .cp-startup-recovery{display:block}
#compose-startup .cp-startup-recovery a{color:inherit;text-decoration:underline}
html[data-compose-starting] #compose-startup[data-ready]{opacity:0;pointer-events:none;transition:opacity 120ms ease-out}
@media(prefers-reduced-motion:no-preference){
  html[data-compose-starting] #compose-startup .cp-sweep-prism{animation:cp-startup-prism 800ms cubic-bezier(.25,.65,.3,1) both}
  html[data-compose-starting] #compose-startup .cp-beam-prism{animation:cp-startup-beam 800ms linear both}
}
@keyframes cp-startup-prism{0%{clip-path:inset(0 100% 0 0) view-box}48%,52%{clip-path:inset(0) view-box}100%{clip-path:inset(0 0 0 100%) view-box}}
@keyframes cp-startup-beam{0%{opacity:0;transform:translateX(0)}10%,75%{opacity:1}100%{opacity:0;transform:translateX(var(--sweep-travel))}}
@media(prefers-reduced-motion:reduce){html[data-compose-starting] #compose-startup[data-ready]{transition:none}}
</style>
<div id="compose-startup">
  <div class="cp-startup-center">
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" aria-hidden="true" focusable="false"><g transform="translate(0 3)">${faces}</g>${effects}</svg>
    <span role="status" class="cp-startup-sr">Loading Compose</span>
    <div class="cp-startup-recovery" role="status">Compose is taking longer to load.<br/><a href="">Try again</a></div>
  </div>
</div>
<script>
  if (document.documentElement.hasAttribute('data-compose-starting')) {
    setTimeout(function () {
      var splash = document.getElementById('compose-startup');
      if (splash && !splash.hasAttribute('data-ready')) splash.setAttribute('data-slow', '');
    }, 12000);
  }
</script>`;
}
