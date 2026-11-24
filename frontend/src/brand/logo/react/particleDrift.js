import cobaltScatter from '../motion/cobalt/scatter.svg?raw';

// Sample the Scatter artwork so the idle trail uses the original particle positions.
export const idleParticles = (cobaltScatter.match(/<circle class="cp-particle tone-[012]"[^>]*\/>/g) || [])
  .filter((_, index) => index % 4 === 0)
  .map(particle => particle.replace('class="cp-particle ', 'class="cp-idle-particle '))
  .join('');
