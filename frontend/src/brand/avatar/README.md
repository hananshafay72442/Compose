# ComposeAvatar

A reusable React SVG recreation of the selected Compose robot: flat rectangular head, white shell, deep muted violet panels and charcoal joints. Transparent background, independent head/eye groups, no image requests or animation libraries.

The paths are a clean vector interpretation, rather than a pixel-for-pixel copy of the illustrated concept. This package provides the front standing pose; it does not rotate into the six reference views.

## Add it to your Vite React project

Copy the `ComposeAvatar` folder into:

    frontend/src/components/ComposeAvatar/

Keep `ComposeAvatar.jsx` and `ComposeAvatar.module.css` together. React 18 or newer is required for `useId`. An existing Vite React project needs no extra dependencies.

For your login page at `src/pages/auth/LoginPage.jsx`:

```jsx
import ComposeAvatar from '../../components/ComposeAvatar/ComposeAvatar';
import styles from '../../features/auth/AuthPage.module.css';
import LoginForm from '../../features/auth/LoginForm';

export default function LoginPage() {
  return (
    <main className={styles.authCard}>
      <div className={styles.avatarPanel}>
        <ComposeAvatar size={220} label="" />
      </div>

      <section className={styles.formPanel} aria-labelledby="login-heading">
        <h1 id="login-heading">Sign in to Compose</h1>
        <LoginForm />
      </section>
    </main>
  );
}
```

Adjust the relative import if your page is in a different directory. Add these styles to `AuthPage.module.css`:

```css
.authCard {
  display: grid;
  grid-template-columns: minmax(180px, 0.8fr) minmax(0, 1fr);
  gap: clamp(24px, 4vw, 56px);
  align-items: center;
  width: min(900px, 100%);
  padding: clamp(24px, 4vw, 48px);
  box-sizing: border-box;
  background: #ffffff;
  border: 1px solid #e9e5ed;
  border-radius: 24px;
}

.avatarPanel {
  display: grid;
  place-items: center;
  min-width: 0;
}

.formPanel {
  min-width: 0;
}

@media (max-width: 640px) {
  .authCard {
    grid-template-columns: 1fr;
  }

  .avatarPanel {
    display: none;
  }
}
```

## Props

| Prop | Default | Meaning |
| --- | --- | --- |
| `size` | `240` | SVG width: pixels as a number, or a CSS string such as `"12rem"`. Height follows its aspect ratio. |
| `animated` | `true` | Occasional blink and a subtle head tilt. |
| `showShadow` | `true` | Small grounding shadow underneath the feet. |
| `label` | `"Compose robot"` | Accessible image title. Set `""` when decorative. |
| `className` | `""` | Additional CSS class on the SVG. |
| `style` | — | Inline React styles, including optional palette overrides. |

```jsx
<ComposeAvatar size={180} />
<ComposeAvatar size="14rem" animated={false} showShadow={false} />
```

The wrapper is not clickable and does not add keyboard focus. If you need a button, wrap it in a real `<button>` with an accessible name. Head and eye animation automatically stops when the visitor enables reduced motion. Setting `animated={false}` also stops it. Multiple instances use unique SVG IDs to avoid gradient/title collisions.

## Adjust the violet

The default is the dark muted violet from the latest concept. Set three CSS variables if you later want to customize it:

```jsx
<ComposeAvatar
  style={{
    '--avatar-violet': '#443454',
    '--avatar-violet-light': '#594765',
    '--avatar-violet-dark': '#35283f',
  }}
/>
```

Use the same names in CSS if preferred. White and charcoal parts stay separate. The `head`, `eyes`, `body`, `legs`, `rightArm`, and `leftArm` groups are named in the source so future edits are easy to locate. Right/left refers to the robot's own right and left.

## Included files

- `ComposeAvatar/ComposeAvatar.jsx` — editable React component.
- `ComposeAvatar/ComposeAvatar.module.css` — responsive sizing and motion.
- `compose-avatar.svg` — standalone static SVG for plain HTML or an `<img>`.
- `preview.html` — self-contained visual preview. Double-click to open in your browser; controls adjust size, motion and backdrop. No server, installation, or external network requests.

## Validation

JSX bundled successfully and rendered with React. Verified unique IDs across multiple instances, valid gradient references, decorative accessibility, and animation-off props. The static SVG was rendered and visually reviewed. Automated browser interaction checks were blocked by the execution environment; use the included preview to review motion in your browser.
