# CampusOS Motion Notes

> **Source**: Observed directly from `screen recording.mp4` (48s, `00:00`–`00:48`, 1fps frames analyzed). Interactions not directly triggered in the 48s clip (accessibility drawer open, mobile full-screen menu, route transitions) are explicitly flagged as inferred/spec-derived.

---

## 1. Observed Timeline & Interactions (`screen recording.mp4`)

| Timestamp | Trigger | Element / Section | Motion Observed | Rough Duration & Easing |
| :--- | :--- | :--- | :--- | :--- |
| `00:00`–`00:02` | **Page Load** | Preloader (`#0D0D0D`) | Thin circular ring draws clockwise around central counter (`14%` -> `88%` -> `100%`). Display words anchored top-left (`CREATIVE`) and bottom-right (`DEVELOPER`). At `100%` (`00:02`), counter swaps cleanly to the crest logo inside the ring, then fades/wipes away to reveal the Hero. | `~2.0s` total count-up (`power2.out`), `~0.4s` reveal wipe (`power3.inOut`) |
| `00:03`–`00:11` | **Hover / Drag** | 3D Wireframe Polyhedron (`Hero`) | **Idle**: slow gentle continuous rotation. **Drag**: orbits smoothly with pointer delta and carries rotational inertia after release, gradually damping back to rest. **Hover textured face**: cursor-following rectangular label (`CLICK TO VIEW MORE`) snaps smoothly to pointer with subtle lag (`lerp`). **Face rotation**: rotating to another featured face updates the top-left bracket tag (`[FRONTEND DEVELOPER]` at `00:03` -> `[GAME DEVELOPER]` at `00:10`). | Inertia damping `~0.08` lerp; cursor follow `~0.15` lerp (`quickTo`); tag swap `~0.25s` fade/slide |
| `00:12`–`00:15` | **Scroll / Hover** | Selected Projects Strip | Horizontal card strip enters on scroll. Hovering `VIEW PROJECT` button transitions background from transparent/white (`1px` border) to solid vivid red (`#EE3834`) with white text (`00:14`). Left/right `<` `>` buttons step the track horizontally. | Button color transition `0.2s ease-out`; track slide `0.5s power3.out` |
| `00:16`–`00:23` | **Hover / Click** | Blueprint Pitch (`[TECH STACK]` / Modules) | Moving pointer across numbered squares (`08` -> `10` -> `05` -> `04` -> `10`) shifts the 4-corner bracket frame onto the active square. Simultaneously: (1) huge left counter rolls vertically like a slot-digit (`00:22` shows digit clipping vertically mid-roll), (2) right heading & paragraph cross-fade, (3) bottom-right `POSITION` / `DEBUT` mono text updates. | Digit vertical roll `~0.35s power3.out`; text cross-fade `~0.25s power2.out` |
| `00:24`–`00:26` | **Scroll / Click** | Experiments Deck | Stacked fanned preview cards in center; clicking `<` `>` cycles front card (`01`) with depth/offset shift and updates left metadata (`YEAR`, `TITLE`, `TOOLS`). | Card stack swap `~0.45s power2.inOut` |
| `00:27`–`00:31` | **Click** | Trading Card Carousel (`SKILLS & !SKILLS`) | Clicking `<` `>` arrows swaps the active card (`ENGLISH` -> `LEAGUE OF LEGENDS` -> `FRENCH` -> `CREATIVITY`) with a crisp horizontal/fade card transition, updating header, central artwork, 5-star blue fill count, and footer status line. | `~0.35s power3.out` card swap + star fill update |
| `00:32`–`00:35` | **Scroll** | Dotted Map Section | Circular dot-matrix map reveals with colored country dots + legend items on right. | `~0.6s power2.out` reveal |
| `00:36`–`00:40` | **Scroll + Continuous** | Kinetic Headline & Marquee | Center uppercase headline sits over a continuous, linear infinite horizontal background marquee (`ANDRÉS SALAZAR • CREATIVE DEVELOPER`) in low-contrast grey. | Marquee: constant linear loop (`20s–30s` per cycle, `ease: "none"`) |
| `00:40`–`00:48` | **Scroll + Hover** | White Footer + Half Polyhedron | Footer fades/scrolls into view; bottom half of the wireframe polyhedron peeks from bottom edge, slowly rotating (`00:42`–`00:48`) and subtly reacting to pointer proximity/drag. | Continuous slow idle angular velocity (`~0.15 rad/s`) |

---

## 2. Interactions Required by Spec (Not Clicked in 48s Clip)

These controls are visible in the UI (`[accessibility icon]` on right edge, top nav, Roadmap hover in `element 1.png`) and must follow the exact visual system:

1. **Roadmap / Lineup Card Hover** (visible in `element 1.png` static board):
   - **Default**: Dark card (`#0D0D0D`) with bottom blue gradient (`#304FBB`), small index + year + title.
   - **Hover**: Card fill snaps/transitions to vivid red (`#E44543`) with subtle vertical stripe overlay; a framed thumbnail card pops directly above it (`y: 8 -> 0`, `autoAlpha: 0 -> 1`, `0.25s power2.out`) showing preview image + `VIEW MODULE ▶`.
2. **Page Transitions & Full-Screen Menu**:
   - **Page Transition**: Crisp dark/stripe curtain wipe (`#0D0D0D`, `0.45s power3.inOut`) matching the Preloader's reveal aesthetic.
   - **Mobile / Full-Screen Menu**: Toggled overlay on `#0D0D0D` with dot-grid texture, large `Chakra Petch` stacked links (`stagger: 0.05s`, `y: 24 -> 0`, `0.35s power3.out`), and `1px` dividers.
3. **Accessibility Panel** (Floating `[accessibility icon]` button at right edge, `top: 50%`, `right: 0`):
   - **Click**: Slides out a sharp-cornered `0px`-radius drawer from the right (`xPercent: 100 -> 0`, `0.3s power3.out`).
   - **Toggles**:
     - `Animations ON/OFF`: Immediately pauses/disables GSAP timelines, Lenis smoothing, marquee, and 3D continuous rotation (switches 3D to static fallback). Also auto-respects `prefers-reduced-motion: reduce`.
     - `Readable Mode`: Increases body size (`16px -> 18px`), boosts contrast, swaps `Chakra Petch` all-caps headings to clean `Inter` mixed-case if enabled, disables decorative stripes/dot grids.
     - `Sound`: Toggles subtle UI hover/click micro-tones (muted by default).
     - `Language`: Switches UI microcopy / labels cleanly (e.g. `EN` / `HI` or `EN` / `ES` / `CODE` — confirm exact language options if needed; default `EN`).

---

## 3. Smooth Scroll & Performance Baseline

- **Lenis + GSAP ScrollTrigger**: Single `gsap.ticker` loop driving `lenis.raf(time * 1000)` with `gsap.ticker.lagSmoothing(0)` (`lerp: 0.08`, `smoothWheel: true`).
- **Reduced Motion**: Both `prefers-reduced-motion: reduce` and in-app `Animations OFF` immediately kill/bypass GSAP scroll reveals and stop R3F `useFrame` rotation loops.
