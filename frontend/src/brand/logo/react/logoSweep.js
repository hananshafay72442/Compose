function svgPaths(markup, groupTransform = '') {
  return Array.from(markup.matchAll(/<path\b([^>]+)\/>/g), ([, attributes]) => ({
    d: attributes.match(/\bd="([^"]+)"/)[1],
    transform: [groupTransform, attributes.match(/\btransform="([^"]+)"/)?.[1]].filter(Boolean).join(' '),
  }));
}

export function withLogoSweep(svg, id, particles) {
  const viewBox = svg.match(/\bviewBox="([^"]+)"/)[1];
  const artwork = /<g transform="([^"]+)"><g class="cp-(?:faces|word)"[^>]*>(.*?)<\/g><\/g>/gs;
  const glyphs = Array.from(svg.matchAll(artwork));
  const paths = glyphs.flatMap(([, transform, markup]) => svgPaths(markup, transform));
  const solid = glyphs.map(([markup]) => markup).join('');

  return svg
    .replace(solid, `<g class="cp-sweep-solid">${solid}</g>`)
    .replace('</svg>', `${particles}${logoSweepMarkup(paths, id, viewBox)}</svg>`);
}

export function logoSweepMarkup(paths, id, viewBox, outlineWidth = 2.3) {
  const [x, y, width, height] = viewBox.split(/\s+/).map(Number);
  const geometry = paths.map(({ d, transform }) =>
    `<path d="${d}"${transform ? ` transform="${transform}"` : ''} fill-rule="evenodd" clip-rule="evenodd"/>`
  ).join('');
  const beamWidth = width * .12;
  const slant = height * .19;
  const left = x - beamWidth / 2;
  const beam = `M${left + slant} ${y}h${beamWidth}l${-slant} ${height}h${-beamWidth}Z`;

  return `<g class="cp-sweep-effects" aria-hidden="true" style="--sweep-travel:${width}px;--sweep-stroke:${outlineWidth}">
    <defs>
      <clipPath id="${id}-clip">${geometry}</clipPath>
      <linearGradient id="${id}-prism">
        <stop stop-color="var(--compose-spine, var(--idle-spine))"/><stop offset=".55" stop-color="var(--compose-base, var(--idle-base))"/><stop offset="1" stop-color="var(--compose-top, var(--idle-top))"/>
      </linearGradient>
      <linearGradient id="${id}-light">
        <stop offset=".4" stop-color="#fff" stop-opacity="0"/>
        <stop offset=".59" stop-color="#fff" stop-opacity=".95"/>
        <stop offset=".73" stop-color="var(--compose-base, var(--idle-base))" stop-opacity=".65"/>
        <stop offset="1" stop-color="#fff" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <g class="cp-sweep-prism">
      <rect x="${x}" y="${y}" width="${width}" height="${height}" fill="url(#${id}-prism)" clip-path="url(#${id}-clip)"/>
    </g>
    <g class="cp-sweep-outline">${geometry}</g>
    <g clip-path="url(#${id}-clip)">
      <path class="cp-sweep-beam cp-beam-prism" d="${beam}" fill="url(#${id}-light)"/>
      <path class="cp-sweep-beam cp-beam-outline" d="${beam}" fill="url(#${id}-light)"/>
      <path class="cp-sweep-beam cp-beam-light" d="${beam}" fill="url(#${id}-light)"/>
    </g>
  </g>`;
}
