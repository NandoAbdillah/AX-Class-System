# LyfeeAX Design Direction

## Design Read
Reading this as: Interactive 2.5D/3D Virtual Campus Twin and Spatial Room Booking Platform (LyfeeAX) for Teknik Informatika UNESA students and building managers, styled as a Dark-first Obsidian-and-Champagne architectural spatial twin with a crisp Parchment Light counterpart, dial ENERGY 3 / RHYTHM 3 / MOTION 3.

## Dials
- Dial: ENERGY 3 / RHYTHM 3 / MOTION 3
- ENERGY 3: Full-viewport interactive Gedung A10 cutaway stage paired with monumental Cinzel serif display typography (`LYFEE IN A10`), curved vertical floor arc selector, real-time campus telemetry HUD, and bottom Chibi avatar switcher dock.
- RHYTHM 3: Spatial hero stage above the fold transitions into structured editorial facility recommendations, accessibility corridor specs, and split academic schedule & leaderboard ledgers.
- MOTION 3: GSAP choreographed hero entrance + ScrollTrigger once-only reveals (`transform`/`opacity` only), paired with Motion (`motion`) spring physics on floor arc transitions, avatar preset selection, and live AI companion voice reactivity. Stops cleanly under `prefers-reduced-motion: reduce` or the Accessibility Suite "Hentikan Animasi" toggle.

## Identity & Motif
- Product Name: **LyfeeAX** (`AX` represents Roman numeral X for Gedung A10 Teknik Informatika UNESA).
- Identity Motif: Architectural coordinate tags (`[ A10 ]`), curved isometric floor-level gauge (`01`..`04`, `AUDITORIUM`, `EKSTERIOR`), and Gedung A10's warm amber terracotta roofs against deep obsidian/cobalt night contrast.

## Color System (2 Core + 1 Accent, Dual Theme)
- Core Neutral (Dark, primary showcase): Canvas `#070B14`, Surface `#0E1525`, Elevated `#141E33`, Sunken `#0A101D`, Border `#23304A`, Ink `#F3F6FC`, Muted Ink `#9BA8C0`.
- Core Neutral (Light, parchment counterpart): Canvas `#F6F2EA`, Surface `#FFFFFF`, Elevated `#FFFFFF`, Sunken `#ECE6DA`, Border `#D6CFC1`, Ink `#111827`, Muted Ink `#475467`.
- Core Brand (UNESA Cobalt-Sky): `#17438F` (Light) / `#3898EC` & `#7CC9FF` (Dark). Used for floor structure, secondary controls, and accessibility highlights.
- Deliberate Accent (Warm Terracotta Amber): `#B54010` (Light) / `#EA6A25` (Dark, paired with `#070B14` dark ink on filled fills or champagne `#FBE1A8` text on dark surface for >= 4.5:1 WCAG AA contrast).
- Monument Display Gradient: Champagne Gold (`#FBE1A8` -> `#E6A454` -> `#C9762D`) in Dark mode; Deep Bronze-Cobalt (`#6E3310` -> `#B55417` -> `#153166`) in Light mode.
- Real-State Semantic Tokens:
  - Available Room: `#137547` (Light) / `#34D399` (Dark)
  - Occupied / Scheduled Room: `#9A4406` (Light) / `#FBBF24` (Dark)
  - Accessibility Route: `#0369A1` (Light) / `#38BDF8` (Dark)

## Typography
- Monumental Display (`--font-monument`): `Cinzel` (700, 800) exclusively for `LYFEE IN A10` hero centerpiece.
- Architectural Headings (`--font-display`): `Bricolage Grotesque` (600, 700) for section titles, floor headers, and room labels.
- Interface & Body (`--font-sans`): `Plus Jakarta Sans` (400, 500, 600, 700) for crisp Indonesian copy and controls.
- Tabular Data (`--font-mono`): `JetBrains Mono` (500, 600) strictly for room codes (`A10.01.19`), floor telemetry counts, time ranges, and XP numbers.

## One-Line Decision Reasons (R-31)
- Why Obsidian + Champagne Gold + Cobalt (Dark) and Parchment + Bronze + Cobalt (Light): Mirrors the exact architectural diorama lighting of Gedung A10 at night while keeping bright daytime legibility outdoors on mobile.
- Why subtle glass only on the 2 HUD overlays (Top-Right Telemetry HUD & Bottom Avatar Dock): Keeps the interactive 3D building unobstructed behind floating telemetry while all page cards and drawers stay solid matte.
- Why GSAP + Motion: GSAP drives crisp timeline/ScrollTrigger choreography with zero layout thrash, while Motion spring physics make floor switching and Chibi selection feel tactile.
- Why Dual Neural TTS (Edge `id-ID-GadisNeural` / `id-ID-ArdiNeural` + Piper WASM fallback): Delivers natural, cheerful female/male Indonesian voices matched to the student's selected Chibi character without Google Translate or separate TTS servers.
