import cobaltScatter from '../motion/cobalt/scatter.svg?raw';

const markTop = 10;
const markBottom = 98;

// Match the bottom-to-top reveal so each particle returns to its own row.
export const idleParticles = Array.from(
  cobaltScatter.matchAll(/<circle class="cp-particle tone-[012]"[^>]*\bcy="([\d.]+)"[^>]*\/>/g),
  ([particle, y]) => {
    const risePosition = (markBottom - Number(y)) / (markBottom - markTop);
    return particle
      .replace('class="cp-particle ', 'class="cp-idle-particle ')
      .replace('style="', `style="--rise-position:${risePosition.toFixed(4)};`);
  },
).join('');
