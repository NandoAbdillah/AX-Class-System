# A10 Studio Architecture

Pixel-art studio for Teknik Informatika UNESA, mounted at `/studio` inside the
A10 class-book SvelteKit app. The studio is a self-contained subsystem under
`src/lib/studio/`; the class-book pages keep their own layout and styles.

## Folder map

```
src/
├─ routes/
│  ├─ +layout.svelte              # class-book chrome; skipped on /studio
│  └─ studio/
│     ├─ +layout.svelte          # studio shell: fonts, tokens, pixel.css, theme/motion
│     └─ +page.svelte            # HUD: TopBar, module host, wave roadmap, assistant dock
└─ lib/studio/
   ├─ types.ts                   # every shared studio type and contract
   ├─ ARCHITECTURE.md            # this document
   ├─ components/
   │  ├─ pixel/                  # design-system primitives (no business logic)
   │  │  ├─ icons.ts             # 16×16 rect-based icon set + IconName
   │  │  ├─ PixelIcon.svelte
   │  │  ├─ PixelButton.svelte
   │  │  ├─ PixelPanel.svelte
   │  │  ├─ PixelBadge.svelte
   │  │  ├─ PixelToggle.svelte
   │  │  ├─ PixelTabs.svelte
   │  │  ├─ PixelProgress.svelte
   │  │  ├─ PixelModal.svelte
   │  │  ├─ PixelSlider.svelte
   │  │  └─ PixelToast.svelte
   │  └─ hud/                    # studio chrome composed from primitives
   │     ├─ TopBar.svelte
   │     └─ ModulePlaceholder.svelte
   ├─ data/
   │  └─ assetManifest.ts        # single source of truth for studio assets
   ├─ engine/
   │  ├─ rafLoop.ts              # one shared requestAnimationFrame clock
   │  ├─ assetLoader.ts          # image preloader + cache
   │  ├─ sfx.ts                  # Web Audio 8-bit synth
   │  └─ particlePool.ts         # pre-allocated canvas particle pool
   ├─ stores/
   │  └─ studio.svelte.ts        # runes store: module, theme, avatar, layers, perf
   └─ styles/
      ├─ tokens.css              # palette, fonts, spacing, theme vars
      └─ pixel.css               # pixel chrome, buttons, badges, sliders, motion
```

## Shared contracts

- **`types.ts`** owns the vocabulary: `StudioModule`, `ThemeMode`, `AvatarConfig`,
  `AvatarLayerId`, `AssistantState`, `AssetEntry`, `AvatarPreset`,
  `BuildingHotspot`, `LayerMeta`, `DialogueMessage`.
- **`studio.svelte.ts`** is the only global store. Read state directly
  (`studio.theme`); mutate through its methods (`setModule`, `setTheme`,
  `setSfx`, `setReducedMotion`, `equip`, `toggleLayer`, `setPerf`). Preferences
  persist to `localStorage` under `a10-studio-prefs` and are restored after
  mount via `restorePrefs()` (never during SSR).
- **`tokens.css`** is the authoritative palette: UNESA navy/blue/sky, orange,
  yellow, warm paper surfaces. No purple, indigo, pink, neon glow, or glass.
- **`pixel.css`** owns the visual language: notched borders, stepped shadows,
  `image-rendering: pixelated` helpers, themed scrollbars, range-slider skin,
  tooltips, and motion utilities. Components reuse these classes instead of
  inventing a second design system.
- **Motion rule:** animate `transform` and `opacity` only. Both
  `prefers-reduced-motion` and `.studio-root[data-motion='reduced']` disable
  animation globally through `pixel.css`.

## Component inventory

| Primitive | Contract |
|---|---|
| `PixelIcon` | `name: IconName`, `size?`, `title?`; renders the rect set from `icons.ts`. |
| `PixelButton` | `variant`, `size`, `pressed?`, `ariaLabel?`, `onclick?`, slot children. |
| `PixelPanel` | `title?`, `subtitle?`, `label?`, `variant` (`default/raised/inset`), `actions`/`footer` snippets. |
| `PixelBadge` | `tone` (`neutral/info/success/warning/danger`). |
| `PixelToggle` | `role="switch"`, `aria-checked`, visible label, keyboard-operable button, `onchange(checked)`. |
| `PixelTabs<T extends string>` | Generic tabs, roving tabindex, `role="tablist"`, arrow/Home/End keys, `aria-selected`, `onchange(id)`. |
| `PixelProgress` | `value/max/label`, `role="progressbar"`, `aria-valuenow`, transform-scaled striped fill. |
| `PixelModal` | Native `<dialog>`, controlled `open`/`onclose`, focus on open, dithered opaque `::backdrop` (no blur). |
| `PixelSlider` | Label + `<output>` readout, fully themed native range input (keyboard for free). |
| `PixelToast` | Tone-styled stack item, auto-dismiss timer cleaned up on destroy, plus `toasts` store and `pushToast`/`dismissToast` helpers exported from its module script. |

`TopBar` composes the HUD: UNESA mark, `TEKNIK INFORMATIKA • UNESA • A10`
title, mode tabs bound to `studio.setModule`, theme cycle (day → sunset →
night), SFX toggle, reduced-motion toggle, and a live FPS/ms pill sampled from
`rafStats()` through `subscribeFrame` (unsubscribed on destroy).

## Asset mapping

`assetManifest.ts` maps the untouched originals in `reference-assets/` to
served paths under `static/studio/`:

| Source | Served path | Kind |
|---|---|---|
| `avatar_assets (2)/**` male PNGs | `/studio/avatar/male/**` | real image |
| `avatar_assets_female/**` PNGs | `/studio/avatar/female/**` | real image |
| `3d A10/A10.glb` | `/studio/models/A10.glb` | real model |
| `static/images/unesa.png` | `/images/unesa.png` | real brand image |

Entries with `kind: 'modular-overlay'` are **procedural**: their `src` is
`overlay:<overlayId>` and a later wave renders them as SVG slots (hair,
glasses, accessories, VFX) on top of the official base PNGs. Layer order comes
from the shared `Z` map in the manifest and matches `AvatarLayerId`.

## Engine contracts

- **`rafLoop.ts`** — one clock for the whole studio. `subscribeFrame(cb)`
  returns an unsubscribe function; the loop pauses while the tab is hidden.
  `rafStats()` exposes `{ fps, frameMs, subscribers }` for HUD readouts.
  Never start a private `requestAnimationFrame` loop; subscribe and clean up.
- **`assetLoader.ts`** — `preloadImage(src)` returns a cached
  `Promise<HTMLImageElement>`; `cachedImage(src)` reads synchronously. Rejects
  outside the browser instead of crashing during SSR.
- **`sfx.ts`** — `setSfxEnabled(on)` and `playSfx(name)` where `name` is
  `click | equip | success | error | type | whoosh`. The AudioContext is created
  lazily on the first user gesture; muted by default.
- **`particlePool.ts`** — fixed 256-particle pool on one DPR-capped canvas.
  `burst(kind, x, y, count)`, `resize(w, h)`, `destroy()`. Zero allocations per
  frame; always `destroy()` on teardown.

## Wave plan

Each wave is planned and executed as its own workstream.

- **Wave 1 (this foundation)** — types, asset manifest, store, design tokens,
  pixel primitives, HUD shell, `/studio` route, engine stubs, architecture doc.
- **Wave 2** — Avatar Studio: layer composition, inventory browser, overlays,
  presets, JSON/PNG export.
- **Wave 3** — Assistant HUD + Animation Lab: assistant FSM, dialogue,
  commands, sprite-sheet generator.
- **Wave 4** — Campus Stage (three.js `A10.glb`) + Dev Inspector (layer
  debugger, JSON viewer, perf HUD).
- **Wave 5** — Integration, anti-AI-slop audit, QA, responsive check.

## Environment constraint

This environment caps each workstream at **15 unique written files**. Every wave
must be planned within that budget: reuse existing primitives, prefer editing
over adding files, and keep 2–3 slots free for build fixes. A wave that needs
more files is split into another workstream rather than compressed past the
limit.

## Non-negotiables

- SSR-safe: guard `window`, `document`, and `localStorage` (the store and
  engines already do; new code must too).
- Clean up every rAF subscription, timer, and listener on destroy.
- Strict palette; crisp pixel shadows; `image-rendering: pixelated` for pixel art.
- Accessible semantics: real buttons, labels, focus-visible outlines, and
  keyboard operation for every control.
- No dead controls: every rendered tab, toggle, and button changes real state.
