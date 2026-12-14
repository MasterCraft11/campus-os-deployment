# Project Guidelines & Rules

## GSAP Animation Standards

When writing animations in this repository:
- **Default Choice:** GSAP (GreenSock Animation Platform) is installed and is the preferred animation engine.
- **Imports:** Use `import { gsap } from "gsap"` (or named plugin imports such as `import { ScrollTrigger } from "gsap/ScrollTrigger"`). Register plugins once with `gsap.registerPlugin(...)`.
- **Sequencing:** Prefer `gsap.timeline()` for multi-step animations rather than chained `delay` values. Use position parameters (`+=`, `-=`, `<`, labels).
- **Transforms:** Prefer GSAP transform properties (`x`, `y`, `scale`, `rotation`, `xPercent`, `yPercent`) over animating raw CSS `transform` or layout properties (`top`, `left`, `width`, `height`).
- **Opacity:** Prefer `autoAlpha` over `opacity` for fade in/out so elements get `visibility: hidden` at 0 and do not intercept clicks.
- **ScrollTrigger:** Attach to timelines or top-level tweens (never child tweens of a timeline). Use `scrub` for scroll-linked progress or `toggleActions` for discrete triggers. Call `ScrollTrigger.refresh()` after dynamic DOM/layout changes.
- **React:** Prefer `useGSAP()` from `@gsap/react` with `{ scope: containerRef }` to ensure proper scoping and automated cleanup on unmount.
- **Cleanup:** Always kill animations or revert contexts (`ctx.revert()`) when components or routes unmount to prevent memory leaks and zombie tweens.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
