# LyfeeAX Design Direction

## Design Read
Reading this as: Interactive 2.5D Virtual Campus Twin and Spatial Room Booking Platform (LyfeeAX) for Teknik Informatika UNESA students and building managers, in an architectural spatial-motion language, dial ENERGY 3 / RHYTHM 3 / MOTION 2.

## Dials
- Dial: ENERGY 3 / RHYTHM 3 / MOTION 2
- ENERGY 3: The isometric cutaway floor plan of Gedung A10 leads immediately above the fold as an interactive spatial stage rather than a passive marketing banner.
- RHYTHM 3: Sections vary intentionally by job: asymmetric spatial deck (floor rail + 2.5D cutaway map + room/feed drawer), horizontal editorial strip for top-rated facilities, split ledger for active schedules and leaderboard, and focused form sheets.
- MOTION 2: Floor changes animate with vertical isometric layer elevation (`transform` and `opacity` only, 240ms cubic-bezier), room polygons lift on hover/focus, and all non-essential transitions stop under `prefers-reduced-motion: reduce`.

## Identity & Motif
- Product Name: **LyfeeAX** (`AX` represents Roman numeral X for Gedung A10 Teknik Informatika UNESA).
- Identity Motif: Architectural blueprint coordinate tags (`L1 . A10-101`) paired with Gedung A10's signature terracotta-and-cobalt roof geometry.

## Color System (2 Core + 1 Accent, Dual Theme)
- Core Neutral (Light): Canvas `#F5F3EE`, Surface `#FFFFFF`, Sunken `#EAE6DD`, Border `#D5CFC3`, Ink `#121826`, Muted Ink `#475467`.
- Core Neutral (Dark): Canvas `#0B101B`, Surface `#131B2B`, Sunken `#0E1523`, Border `#24314A`, Ink `#F3F5F9`, Muted Ink `#9BA7BC`.
- Core Brand (UNESA Cobalt): `#173F8A` (Light) / `#6D9CF8` (Dark). Used for floor navigation structure, institutional identity, and secondary actions.
- Deliberate Accent (Terracotta Vermilion): `#B54010` (Light, 6.25:1 contrast with white and 5.47:1 on soft tint `#FDECE4`) / `#F26B30` (Dark, 6.9:1 contrast with `#0B101B`). Echoes the four terracotta roofs of Gedung A10 and highlights only primary CTAs and the currently selected room.
- Real-State Semantic Tokens (never decorative):
  - Available Room: `#137547` (Light) / `#34D399` (Dark)
  - Occupied / Scheduled Room: `#B45309` (Light) / `#FBBF24` (Dark)
  - Accessibility Route (Lantai 1 & Lift): `#0369A1` (Light) / `#38BDF8` (Dark)

## Typography
- Headings (`--font-display`): `Bricolage Grotesque` (600, 700). Chosen for its architectural ink-traps that give floor numbers and room titles an unmistakable spatial identity.
- Interface & Body (`--font-sans`): `Plus Jakarta Sans` (400, 500, 600, 700). Chosen for crisp Indonesian legibility across dense schedule cards, forms, and social feed posts.
- Tabular Data (`--font-mono`): `JetBrains Mono` (500, 600). Restricted strictly to room codes (`A10-101`), time ranges, QR/invoice tokens, and XP integers.

## Border Radius Hierarchy
- `16px`: Isometric campus stage container and modal sheets.
- `10px`: Interactive panels, feed cards, and room detail drawer.
- `8px`: Buttons, form inputs, and floor selector tabs.
- `4px`: Monospace room code stamps (`A10-101`).

## One-Line Decision Reasons (R-31)
- Why Terracotta + Cobalt palette: Connects UNESA's official navy identity directly to the four terracotta roofs of the real Gedung A10 3D model.
- Why Asymmetric Spatial Layout: Users come to locate an empty room on a specific floor and book or check into it, so the floor cutaway map must be the primary workspace.
- Why Bricolage Grotesque + Plus Jakarta Sans + JetBrains Mono: Separates architectural spatial headings, conversational Indonesian feed text, and tabular schedule codes without terminal-cosplay monospace headings.
- Why Dual Light/Dark Theme: Students check rooms outdoors on mobile in bright daylight and work late in computer labs at night.
- Why Smooth Chibi Character Avatars: Preserves the official UNESA Informatics character illustrations already in `static/studio/avatar` without clashing pixel-block overlays.
