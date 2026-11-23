# Compose logo for React and Vite

Copy the brand folder into src. Keep the react and motion folders together.

## Files

| Folder | Contents |
| --- | --- |
| react/ | ComposeLogo.jsx and its sizing stylesheet |
| motion/cobalt/ | fold.svg, sweep.svg, scatter.svg, ping.svg |
| motion/violet/ | fold.svg, sweep.svg, scatter.svg, ping.svg |

Each SVG contains its artwork, colors and CSS animation. The React component imports the files, looks up a palette and motion, and displays the selected SVG.

## Use in your navbar

Adjust the import path to your component location.

```jsx
import ComposeLogo from '../../brand/react/ComposeLogo.jsx';
import styles from './Navbar.module.css';

export default function Navbar() {
  return (
    <nav className={`${styles.navbar} compose-hover`}>
      <a href="/" aria-label="Compose home">
        <ComposeLogo
          palette="cobalt"
          motion="fold"
          width={140}
          label=""
        />
      </a>

      {/* Your navigation links */}
    </nav>
  );
}
```

The global compose-hover class makes the entire navbar trigger the animation. Omit that class to animate when hovering over the logo itself. Keyboard focus on its link also starts the animation.

This version uses CSS for hover. Remove useRef, navRef, ref={navRef}, and triggerRef={navRef} if they were only used for the earlier logo component.

## Choose a motion

| motion value | Effect |
| --- | --- |
| fold | The C's three panels lift apart and settle back together |
| sweep | A cursor sweeps the lettering away and reveals it again |
| scatter | The C breaks into particles and reassembles |
| ping | The C becomes a ringing bell and returns |

```jsx
<ComposeLogo palette="violet" motion="scatter" width={240} />
```

The supported palette values are `cobalt`, `violet`, `green`, and `theme`. Use `theme` in Compose to follow the active palette from `src/styles/palettes.css`. Green and theme reuse the same SVG animations through CSS color variables. Defaults are cobalt, fold and a width of 140 pixels. Use label="" inside a home link that already has an accessible name. Use the default label when displaying the logo on its own.

## How the component works

The ?raw suffix asks Vite to import each SVG as a text string. The logos object groups those strings by palette and animation. colorOptions chooses the palette, and logoSvg chooses the motion. dangerouslySetInnerHTML inserts that local SVG into the page so CSS can animate its parts.

The component imports its own CSS. The SVGs contain the animation keyframes. These files use the light-background palette colors.

Open any SVG directly in a browser and hover over it to play. Embedding it through an img element uses the browser's image interaction rules. The React component embeds it inline for hover playback.

Moving away restores the resting logo. The system reduced-motion setting keeps the logo still. The animation plays once per hover or focus entry.

For this simpler interface, palette, motion, width and label are the supported props.
