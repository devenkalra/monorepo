# Trips App — UI Architecture & Workflow Contract

## 1. Tech & Styling Constraints
- **Stack:** React 19, React Router v7 (`react-router-dom`), Vite 7, Tailwind CSS v4.
- **Styling Rule:** Use Tailwind CSS v4 utilities and CSS-first `@theme` semantic tokens in `src/index.css` exclusively. **Do NOT import or extend `mockup/mockup.css`.**
- **Theme Tokens (`src/index.css`):** Define `@theme` variables (`--color-surface`, `--color-surface-subtle`, `--color-ink`, `--color-ink-muted`, `--color-accent`, `--color-border`) and avoid arbitrary hex codes in JSX.
- **No Nested Cards:** Never place a bordered/shadowed card inside another card. Separate `Trip → Leg → Day → Item` using whitespace, subtle background shifts (`bg-surface-subtle`), and `1px` dividers (`border-border`).

## 2. Routing & 4-Zone Application Shell
Use React Router v7 nested routes so the shell persists across view switches without losing selection state:
- `/trips` — Trip List & `.zip` Import entry screen
- `/trips/:tripId` — Persistent `<TripWorkspaceLayout />` with default redirect to `itinerary`:
  - `/trips/:tripId/itinerary` (Guided Hierarchy: Trip → Legs → Days → Travel / Stops / Activities)
  - `/trips/:tripId/table` (Flat Master Schedule Table with Leg/Type filters)
  - `/trips/:tripId/calendar` (Time-blocked Multi-Day Calendar Grid)
  - `/trips/:tripId/documents` (Global Documents & Media Rollup across all entities)
  - `/trips/:tripId/report` (Multi-level Summary Report rendered via `react-markdown` + `remark-gfm`)
- Right Inspector & Ideas Tray state lives in URL search params (`?inspect=travel:42` and `?ideas=open`) so browser Back/Forward and deep links work cleanly.

### Fixed Screen Zones inside `<TripWorkspaceLayout />`
1. **Top Bar (`h-14`):** Trip Title, Date Range badge, Primary Lens Tabs (`Itinerary`, `Table`, `Calendar`, `Documents`, `Report`), `Ideas` toggle button, `Share` button, and `Export .zip` action.
2. **Left Outline Rail (`w-64`, collapsible):** Hierarchical jump-tree (`Trip Overview → Legs → Days`). Clicking scrolls/filters the Main Canvas; clicking the inspect icon opens that `Trip`, `Leg`, or `Day` in the Right Inspector.
3. **Main Center Canvas (`flex-1 overflow-y-auto`):** Renders only the active `<Outlet />` lens.
4. **Right Contextual Inspector (`w-96` slide-over, open only when `?inspect=` is set):** Single universal drawer for `Trip`, `Leg`, `Day`, `Travel`, `Stop`, and `Activity`.

## 3. Universal Right Inspector (`<EntityInspector />`)
Every entity uses this exact 3-tab structure:
- **Tab 1 — `Details`:** Editable fields tailored to entity type. For `Travel`, use `@bldrdojo/timezones` + `city-timezones` for departure/arrival city timezone pickers and show computed cross-timezone duration read-only.
- **Tab 2 — `Comments`:** Chronological thread + comment composer wired to DRF comments endpoint.
- **Tab 3 — `Files & Images`:** Upload dropzone + attachment list/gallery for that entity.

## 4. Key Workflow & Density Rules
- **Progressive Setup Banner:** If a trip has 0 Legs or 0 Travel items, show a dismissible 4-step progress strip at the top of `Itinerary` (`1. Trip Dates → 2. Add Legs → 3. Flights & Stays → 4. Daily Activities`).
- **Max 3 Data Points per Row:** In `Itinerary`, `Table`, and `Calendar`, each item displays only: **(1)** Local Time / Cross-TZ arrival badge, **(2)** Type icon + Title, and **(3)** Primary detail (airline/hotel/location) + subtle attachment/comment counters (`💬 2` `📎 1`). All other fields stay in `<EntityInspector />`.
- **Ideas Scratchpad (`?ideas=open`):** Renders as a split-pane drawer next to the Main Canvas (not a full-page route) so users can collect ideas and click **"Move to Day…"** while viewing their itinerary.
- **Cascade Edits:** When changing Trip start/end dates or Leg/Day reordering triggers backend cascade shifts, display a non-blocking banner summarizing affected days.
- **Read-Only Permissions:** When the user's trip permission is `view` (or accessed via public share link), hide all `+ Add`, reorder drag handles, and delete buttons rather than showing disabled inputs.