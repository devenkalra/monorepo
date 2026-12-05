# Trips App — Narrow-First Single-Canvas Architecture (`trip-frontend/UI_ARCHITECTURE.md`)

## 1. Core Design Philosophy (Mindtrip-Inspired)
- **Narrow-First Single Column:** Design for a `390px`–`768px` centered single-column canvas (`max-w-3xl mx-auto w-full`). On wide screens, keep the same clean centered stream with generous breathing room—**never** split into persistent multi-column rails or permanent side-by-side drawers.
- **One Surface at a Time:** The user views **only one primary lens** at a time (`Itinerary`, `Calendar`, `Table`, `Ideas`, `Media & Docs`, `Report`).
- **Overlaid Editing & Details:** All creation, editing, comments, and file uploads happen inside a **slide-over bottom/right sheet** (`?inspect=<type>:<id>` or `?create=<type>`). Closing the sheet returns the user to the exact scroll position of the active canvas.
- **Tailwind v4 Only:** Use Tailwind CSS v4 utilities and `@theme` semantic tokens in `src/index.css` exclusively. Remove all imports and usages of `mockup/mockup.css`.

---

## 2. Routing & Navigation Shell (`<TripSingleCanvasLayout />`)
Use React Router v7 nested routes under `/trips/:tripId`:
- `/trips` — Clean single-column Trip List + `.zip` Import button
- `/trips/:tripId` — Persistent `<TripSingleCanvasLayout />` (defaults to `itinerary`):
  - `/trips/:tripId/itinerary` — Hero Trip Header + Sticky Leg/Day Jump Pills + Vertical Day-by-Day Stream
  - `/trips/:tripId/ideas` — Dedicated Ideas & Saved Places Board (with one-tap **"Add to Day…"**)
  - `/trips/:tripId/calendar` — Focused 1-Day / 3-Day Agenda Strip (7-day grid only when explicitly toggled on `lg+`)
  - `/trips/:tripId/table` — Compact Scannable Schedule List (horizontal scroll contained inside table wrapper)
  - `/trips/:tripId/media` — Unified Photos & Documents Gallery grouped by `Leg → Day`
  - `/trips/:tripId/report` — Clean Markdown Summary Report (`react-markdown` + `remark-gfm`) with depth selector

### Shell Chrome (Minimal & Thumb-Friendly)
1. **Compact Sticky Top Bar (`h-14`):**
   - Left: `← Trips` back link + truncated Trip Title (tapping opens `?inspect=trip:<id>`).
   - Right: `Share` button + `⋯` Overflow Menu (`Export .zip`, `Trip Settings`, `Delete`).
2. **Primary View Switcher (Sticky Pill Bar / Bottom Nav on Mobile):**
   - Single-row scrollable pill tabs: `Itinerary` | `Ideas` | `Calendar` | `Table` | `Media & Docs` | `Report`.
   - Active tab has high-contrast pill styling; zero secondary toolbars stacked underneath.
3. **Contextual Leg / Day Scrubber (Inside `Itinerary` only):**
   - A clean sticky horizontal pill strip (`All Legs` · `Leg 1: Bangkok` · `Leg 2: Chiang Mai` · `+ Leg`) that smoothly scrolls to or filters that Leg/Day without needing a left sidebar.

---

## 3. Clean Card & Row Visual Hierarchy
- **No Nested Cards:** Never put cards inside cards.
- **Trip & Leg Headers:** Editorial typography—large Trip Title, date range + duration pill, and subtle Leg dividers (`border-t border-border pt-6`) with Leg title, date span, and an `Edit` / `•••` trigger.
- **Day Sections:** Clean sticky Day subheader (`Day 1 · Sat, Jan 9`) with a quiet `+ Add` pill on the right (hidden in read-only `view` mode).
- **Item Rows (`Travel`, `Stop`, `Activity`):**
  - Single-line or two-line compact rows (`min-h-12`) separated by hairlines (`divide-y divide-border`):
    - **Leading:** Time / Cross-TZ arrival badge (`09:30` / `+1d`) + Type icon.
    - **Center:** Bold Title + 1-line subtitle (route, hotel name, or neighborhood).
    - **Trailing:** Subtle badge counts (`💬 2`, `📎 1`) + chevron `›`.
  - Tapping anywhere on a row opens `?inspect=<type>:<id>`.

---

## 4. Overlaid Inspector & Creation Sheets
All overlays render as a **centered/bottom sheet on mobile (`fixed inset-x-0 bottom-0 top-12 rounded-t-2xl`)** and a **clean floating right overlay panel (`sm:inset-y-4 sm:right-4 sm:left-auto sm:w-[440px] sm:rounded-2xl`)** over a dimmed backdrop (`bg-black/30`), never squeezing the underlying canvas:
- **`<EntityInspector />` (`?inspect=<type>:<id>`):**
  - Sticky sheet header with Entity Type badge, Title, `Move Up / Down` buttons, and `✕ Close`.
  - 3 clean segmented tabs: **`Details`** (form fields + `@bldrdojo/timezones` city pickers), **`Comments`** (thread + input), and **`Media & Docs`** (photos/files for that item).
- **`<QuickAddSheet />` (`?addToDay=<dayId>` or `?addLeg=1`):**
  - Lightweight sheet to add a `Leg`, `Travel`, `Stay/Stop`, `Activity`, or pull an item directly from the `Ideas` list into that Day.

---

## 5. Permission & Cascade Rules
- **Read-Only (`view` / public share link):** Hide all `+ Add`, `+ Leg`, `Move Up/Down`, and `Delete` controls cleanly.
- **Cascade Edits:** When editing Trip dates or Leg duration shifts downstream days, show a concise dismissible toast at the bottom of the screen summarizing the shift.