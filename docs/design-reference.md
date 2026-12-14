# CampusOS Design Reference

> **Source of Truth**: Visual look, exact hex colors, typography, layout, and spacing extracted from the 6 attached reference boards (`hero.png`, `view.png`, `element 1.png`, `format.png`, `footer.png`, `elements.jpg`). All outer showcase frames and original branding are excluded; only the interior site panels and mechanics are translated to **CampusOS**.

---

## 1. Exact Color Tokens (Sampled from Reference Images)

| Token Name | Hex Value | Source Sample | CampusOS Semantic Role |
| :--- | :--- | :--- | :--- |
| `--bg-light` | `#FDFDFD` | `hero.png` interior | Primary light section & dashboard background |
| `--bg-white` | `#FFFFFF` | `footer.png` interior | Pure white cards, footer surface, badge text |
| `--bg-dark` | `#0D0D0D` | `element 1.png` interior | Dark sections (Loader, Roadmap/Lineup, Experiments) |
| `--bg-dark-elevated` | `#131313` | `hero.png` CONTACT button | Dark button on light surface, dark borders (`#242424`) |
| `--bg-dark-btn` | `#565F6E` | `element 1.png` CONTACT button | Grey/slate CTA button on dark pages |
| `--accent-red` | `#EE3834` | `format.png` background | Vivid primary red (High priority, hover cards, red section) |
| `--accent-red-bright` | `#FA4654` | `format.png` card body | Card highlight red |
| `--accent-red-marker` | `#F4382F` | `view.png` map squares | Module marker red squares, hero active vertices |
| `--accent-red-hover` | `#E44543` | `element 1.png` hovered card | Hovered Roadmap / Priority card fill |
| `--accent-blue` | `#6795FF` | `hero.png` / `view.png` backdrop | Cornflower blue stripe accent & highlights |
| `--accent-blue-royal` | `#3051A1` | `format.png` card band | Deep royal blue card header band & gradient |
| `--accent-blue-card` | `#304FBB` | `element 1.png` blue card | Default Roadmap / Upcoming card gradient bottom |
| `--accent-blue-bright` | `#2976FC` | `view.png` #01 square | Highlighted core module marker (`01`) |
| `--accent-blue-stripe` | `#3A5DAE` | `hero.png` / `view.png` stripes | Secondary stripe blue |
| `--bg-deep-blue` | `#071A3B` | Recolored from `view.png` `#051E0F` / `#006734` | **CampusOS Modules section** dark-blue base (replaces green) |
| `--bg-deep-blue-stripe` | `#0E336B` | Recolored from `view.png` `#006233` | Faint vertical stripe bars on Modules section |
| `--text-primary-light` | `#0D0D0D` | `hero.png` heading | Primary ink on light backgrounds |
| `--text-muted-light` | `#6B7280` | `hero.png` secondary code | Muted comments & secondary copy on light surfaces |
| `--text-primary-dark` | `#FFFFFF` | `element 1.png` / `format.png` | Primary ink on dark & colored surfaces |
| `--border-hairline` | `rgba(13,13,13,0.12)` | Light panels | 1px crisp borders (`rgba(255,255,255,0.14)` on dark) |
| `--dot-grid-light` | `rgba(13,13,13,0.12)` | `hero.png` dot grid | 1px dot every 20px on light pages |
| `--dot-grid-dark` | `rgba(255,255,255,0.08)` | `element 1.png` dot grid | 1px dot every 20px on dark pages |

> **Green-to-Deep-Blue Mapping**: `view.png` uses deep pitch green (`#051E0F` center + `#006734` stripes) for high contrast against red `#F4382F` and blue `#2976FC` squares. CampusOS replaces this with deep navy/royal blue (`#071A3B` base + `#0E336B` stripes) while preserving identical luminance contrast.

---

## 2. Typography (Proposed Google Fonts Picks — Pending User Confirmation)

| Role | Visual Trait in Reference | Proposed Google Font | Weights | Usage |
| :--- | :--- | :--- | :--- | :--- |
| **Display** | Squared, techno-geometric, chamfered corners, all-caps, slashed/squared `0` (`06`, `CREATIVE DEVELOPER`) | **`Chakra Petch`** | `600`, `700` | Hero H1, Section H2, huge `01`–`08` counters, Footer headline, big card numbers |
| **Mono** | Clean technical monospace for bracket labels, nav, code comments, variable lines | **`JetBrains Mono`** | `400`, `500`, `700` | Top nav, `[BRACKET TAGS]`, `/* COMMENTS */`, `var = undefined;`, `CLICK TO VIEW MORE`, buttons |
| **Body Sans** | Neutral, readable small sans for paragraph blurbs and dashboard tables | **`Inter`** | `400`, `500`, `600` | Hero blurb, module descriptions, dashboard data tables, form inputs |

---

## 3. Spacing Scale, Shapes & Textures

- **Spacing Scale**: `4px` base unit (`4, 8, 12, 16, 24, 32, 48, 64, 96, 128px`).
  - Page horizontal padding: `24px` (mobile) / `48px` (desktop).
  - Section vertical rhythm: `96px`–`128px` per full-width block.
- **Shapes & Borders**:
  - **Zero border radius (`0px`)** on all cards, buttons, modals, inputs, and tooltips.
  - **1px crisp borders** (`border-width: 1px`).
  - **Corner-bracket frames**: 4 L-shaped `8px × 8px` corner ticks around feature icons and active blueprint squares (`view.png`).
  - **Tiny pixel glyphs**: 3×3 or 4×4 square pixel clusters anchored near hero bottom corners (`hero.png`).
- **Background Textures**:
  - **Subtle Dot Grid**: `radial-gradient(var(--dot-grid) 1px, transparent 1px)` at `20px × 20px` background size across all pages and dashboards.
  - **Diagonal / Vertical Stripe Bands**: `repeating-linear-gradient` bands (`-30deg` on hero/red sections, `90deg` vertical bars on Modules deep-blue section).

---

## 4. Component Inventory

1. **Crest Logo (`CampusCrest`)**: Sharp octagonal/shield crest SVG containing `CM` / `OS` (replaces `AS/CD`), red top stroke + blue bottom stroke on light, white/accent on dark.
2. **Top Navigation Bar**:
   - Left: Crest logo.
   - Center: Uppercase mono links (`MODULES`, `ROADMAP`, `ABOUT`, `PORTAL`) — active link highlighted in `#EE3834`.
   - Right: Rectangular `SIGN IN` / `CONTACT` button (`#131313` on light, `#565F6E` on dark).
3. **Floating Accessibility Button & Drawer**: Right-edge fixed `36px × 36px` square button with accessibility icon; opens drawer with `Animations ON/OFF`, `Readable Mode`, `Sound`, `Language`.
4. **Bracket Tag & Code Microcopy**: `[STUDENT • FACULTY • ADMIN]`, `/* WELCOME TO CAMPUSOS */`, `missed_deadlines = undefined;`, `campus.isSynced = true;`.
5. **Corner-Bracket Icon Frame**: Icon wrapped in 4 L-shaped corner ticks.
6. **3D Wireframe Polyhedron (`HeroPolyhedron`)**:
   - Truncated icosahedron / geodesic wireframe with `#0D0D0D` edges, vertex dots (`#0D0D0D` + `#F4382F` accents), one face textured with a live Priority preview.
   - Cursor-following tooltip box: `CLICK TO VIEW MORE` (`1px solid #0D0D0D`, `#FFFFFF` fill, crisp offset shadow).
7. **Modules Blueprint Map (`ModulesSection`)**:
   - Deep-blue (`#071A3B`) background with faint vertical stripes (`#0E336B`).
   - Left: Huge `Chakra Petch` `01`–`05` counter + `WHAT IT DOES / MODULES` summary.
   - Center: Architectural grid blueprint with numbered red/blue square nodes (`01 Attendance`, `02 Assignments`, `03 Notes`, `04 Announcements`, `05 Priority Engine`) + `CLICK TO EXPLORE` below.
   - Right: Selected module title, description, and role metadata (`SCOPE: STUDENT • FACULTY • ADMIN`, `RELEASE: V1.0`).
8. **Roadmap / Priority Cards (`LineupCard`)**:
   - Dark surface (`#0D0D0D`) with faint blueprint grid lines.
   - Card anatomy: sharp `0px` box, top-left index (`01`), top-right year/phase (`V1.0` / `DUE 12H`), bottom uppercase title, subtle bottom blue gradient (`#304FBB`) by default.
   - Hover / High-Priority state: switches to vivid red (`#E44543`) with vertical stripe texture and thumbnail preview popup (`VIEW MODULE ▶` / priority action).
9. **Subject Trading Cards (`SubjectCarousel`)**:
   - Red section (`#EE3834`) or clean light dashboard panel.
   - Card anatomy: White top header (`SUBJECT`), `#3051A1` divider band, Subject Code & Name, central graphic/icon, 5-star or attendance bar indicator (`#2976FC` filled vs muted), white footer status line (`68% - ATTEND UPCOMING CLASSES`), `<` `>` arrow buttons.
10. **Footer (`CampusFooter`)**:
    - White surface with dot grid, repeated mono nav links, `LET'S ORGANIZE CAMPUS LIFE.` headline, `campus.isSynced = true;`, contact/links right, and half wireframe polyhedron peeking up from the bottom edge.

---

## 5. Element-to-CampusOS Mapping & Section Rhythm

From `elements.jpg` (Overview Board) + individual boards, the landing page alternates **Light -> Dark -> Color** blocks:

1. **Preloader (`#0D0D0D`)**: Percentage ring + `CAMPUS` / `OPERATING SYSTEM` -> reveals Hero.
2. **Hero Section (`#FDFDFD` Light + Dot Grid)**: 3D Wireframe Polyhedron, `[STUDENT • FACULTY • ADMIN]`, `/* WELCOME TO CAMPUSOS */`, `missed_deadlines = undefined;`, bottom-left H1 (`THE OPERATING SYSTEM FOR COLLEGE LIFE.`), bottom-right summary.
3. **Quick Highlights Strip (`#FFFFFF` Light)**: Horizontal preview cards (`ATTENDANCE`, `PRIORITY ENGINE`, `ANNOUNCEMENTS`) with `<` `>` controls and `>> OPEN PORTAL`.
4. **Modules Blueprint (`#071A3B` Deep Blue + Vertical Stripes)**: Interactive 5-node map (`01`–`05`) with live counter and description swap.
5. **Roadmap / Priority Preview (`#0D0D0D` Dark)**: Fanned deck / lineup grid preview + `>> VIEW FULL ROADMAP`.
6. **Subject Cards Spotlight (`#EE3834` Vivid Red + Diagonal Stripes)**: Left description + `>> STUDENT DASHBOARD`, right interactive `SubjectCard` carousel.
7. **Kinetic Marquee & Identity (`#FDFDFD` Light)**: Centered `ACADEMIC PRIORITY ENGINE` flanked by scrolling mono marquee (`CAMPUSOS • ATTENDANCE • DEADLINES • CLARITY`).
8. **Footer (`#FFFFFF` Light + Dot Grid)**: `LET'S ORGANIZE CAMPUS LIFE.`, `campus.isSynced = true;`, links, and bottom peeking wireframe polyhedron.

**Dashboards (Student / Faculty / Admin)**: Strictly 2D, `#FDFDFD` dot-grid canvas, sharp `0px` borders, `#EE3834` (High/Low Attendance `<75%`), `#3051A1` / `#2976FC` (Upcoming/Normal), `[BRACKET LABELS]`, `Chakra Petch` + `JetBrains Mono` + `Inter` for maximum clarity and speed.
