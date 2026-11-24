import cobaltFold from '../motion/cobalt/fold.svg?raw';
import cobaltSweep from '../motion/cobalt/sweep.svg?raw';
import cobaltScatter from '../motion/cobalt/scatter.svg?raw';
import cobaltPing from '../motion/cobalt/ping.svg?raw';

import violetFold from '../motion/violet/fold.svg?raw';
import violetSweep from '../motion/violet/sweep.svg?raw';
import violetScatter from '../motion/violet/scatter.svg?raw';
import violetPing from '../motion/violet/ping.svg?raw';

import './ComposeLogo.css';

// Each palette contains the same four animation choices.
const logos = {
  cobalt: {
    fold: cobaltFold,
    sweep: cobaltSweep,
    scatter: cobaltScatter,
    ping: cobaltPing,
  },
  violet: {
    fold: violetFold,
    sweep: violetSweep,
    scatter: violetScatter,
    ping: violetPing,
  },
};

// Sample the Scatter artwork so the idle trail uses the original particle positions.
const idleParticles = (cobaltScatter.match(/<circle class="cp-particle tone-[012]"[^>]*\/>/g) || [])
  .filter((_, index) => index % 4 === 0)
  .map(particle => particle.replace('class="cp-particle ', 'class="cp-idle-particle '))
  .join('');

export default function ComposeLogo({
  palette = 'cobalt',
  motion = 'fold',
  width = 140,
  label = 'Compose',
}) {
  const colorOptions = palette === 'theme' || palette === 'green'
    ? logos.violet
    : logos[palette] || logos.cobalt;
  const logoSvg = (colorOptions[motion] || colorOptions.fold).replace(
    '</svg>',
    `<g class="cp-idle-particles" aria-hidden="true">${idleParticles}</g></svg>`,
  );

  return (
    <span
      className="compose-logo"
      data-color={palette}
      style={{ width }}
      role={label ? 'img' : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
      dangerouslySetInnerHTML={{ __html: logoSvg }}
    />
  );
}
