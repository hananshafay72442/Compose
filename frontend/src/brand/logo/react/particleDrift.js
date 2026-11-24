import cobaltScatter from '../motion/cobalt/scatter.svg?raw';

const markTop = 10;
const markBottom = 98;
const riseDuration = 840;

// Match the bottom-to-top reveal so each particle returns to its own row.
export const idleParticles = Array.from(
  cobaltScatter.matchAll(/<circle class="cp-particle tone-[012]"[^>]*\bcy="([\d.]+)"[^>]*\/>/g),
  ([particle, y]) => {
    const height = (markBottom - Number(y)) / (markBottom - markTop);
    const delay = Math.round(height * riseDuration);
    return particle
      .replace('class="cp-particle ', 'class="cp-idle-particle ')
      .replace('style="', `style="--rise-delay:${delay}ms;`);
  },
).join('');
