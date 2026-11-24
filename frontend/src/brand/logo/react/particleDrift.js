import cobaltScatter from '../motion/cobalt/scatter.svg?raw';

// Reuse all of the Scatter artwork's original particle positions.
export const idleParticles = (cobaltScatter.match(/<circle class="cp-particle tone-[012]"[^>]*\/>/g) || [])
  .map(particle => particle.replace('class="cp-particle ', 'class="cp-idle-particle '))
  .join('');
