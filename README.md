# joshuahynes.com

Joshua Hynes's portfolio. React 19, Vite, Tailwind v4 and TypeScript, with pnpm. It is a static single-page app with real paths:

- `/` home
- `/work` the grid of pieces, newest first (the Work link is hidden from the navigation until `showWork` is set to `true` in `src/content/site.ts`; the page itself still resolves)
- `/work/<id>` one piece
- `/about`

Node 24 and `pnpm@10.34.6` (see `.nvmrc` and `package.json`).

## Commands

| Command | What it does |
|---------|--------------|
| `pnpm dev` | Dev server. Draft pieces are visible here. |
| `pnpm build` | Typecheck, then build to `dist/`. |
| `pnpm preview` | Serve `dist/` locally. |
| `pnpm test` | Run the unit tests (Vitest). |
| `pnpm lint` | Run Oxlint (`.oxlintrc.json`: the correctness category, the ESLint and typescript-eslint recommended rules that Oxlint supports, and the React hooks, React Compiler and Fast Refresh rules). |
| `pnpm check` | Validate the content and fail on any `TODO:` placeholder (see below). |
| `pnpm activity` | Refresh `src/data/activity.ts`, the data behind the home drawing (see below). Needs the `gh` CLI, signed in. Reads the active account; `GH_ACCOUNTS=login1,login2 pnpm activity` adds the listed signed-in accounts together. |
| `pnpm layers <playlist-songs.json>` | Rebuild `src/data/layers/songs.json`, the songs drawn on the home ridges (see "Layers on the ridges"). Run it after `pnpm activity`, since the first ridge week decides which songs have a ridge. |
| `pnpm listening [notes-root]` | Rebuild `src/data/listening.json` from the per-day `music.log` files (see "Listening totals"). |
| `pnpm covers` | Fetch album covers for those songs into `public/layers/songs/` (see "Layers on the ridges"). Then run `pnpm layers` again to put the file names on the songs. |
| `pnpm check:agents` | Verify the Claude and Codex agent tooling match (see Agent tooling). Not part of `pnpm check`. |
| `pnpm check:format` | Check a commit message file, PR title or branch name against Conventional Commits: `pnpm check:format title "feat: add a thing"`, `branch [name]` or `commit-msg <file>`. |

## Content model

Everything on the site comes from `src/content/`:

- `types.ts` defines the shape of a piece and of the site details.
- `items.ts` is the list of pieces (`allItems`). It also holds a commented template and a draft example.
- `site.ts` holds your name, role, headline, intro, work history, contact email, the footer stats, `showWork` (whether the Work link shows in the navigation) and `showHeadline` (whether the home page shows the rotating headline; when `false` the page keeps a visually hidden heading with the same sentence, so the ridgeline stands alone).

Pieces are sorted newest first by `date`. A year-only date (`2025`) sorts after every dated month of that year. Pieces with the same date keep their order in `items.ts`.

## How to add a piece

1. Open `src/content/items.ts`. Copy the commented template block (or the draft `example-piece`) and paste it into `allItems`.
2. Fill in the fields. Required unless marked optional:
   - `kind`: always `'work'`.
   - `id`: the URL slug, in lowercase kebab-case. The page lives at `/work/<id>`.
   - `date`: `'YYYY'` or `'YYYY-MM'`, for example `'2026-10'`.
   - `draft`: optional. `true` keeps the piece out of production (see Drafts). Delete the line to publish.
   - `title`: the name shown on the grid and the page.
   - `color`: a flat `#rrggbb` background for the piece. Text on it switches automatically between the page ink and paper, whichever reads better.
   - `headline`: one sentence on what the piece did.
   - `impact`: one to three short results, one per entry.
   - `role`: your role on the piece.
   - `period`: free text timeframe, for example `'Jan to Oct 2026'`.
   - `team`: optional. Who you worked with.
   - `summary`: one or two sentences for the page intro.
   - `story`: optional. Paragraphs for the case study.
   - `credits`: optional. A list of `{ role, name }`.
   - `media`: optional. The cover: `{ kind: 'image' | 'video', src, alt }`. A video may also set `poster`.
   - `gallery`: optional. More media, same shape as `media`.
3. Put images and video in `public/work/<id>/`.
4. Reference them by root path, for example `src: '/work/<id>/cover.jpg'`. Paths that start with `/` are resolved against the deploy base path automatically, so the same value works in production and in PR previews.
5. Run `pnpm dev` and open `/work/<id>`.
6. When it is ready, remove `draft: true` and run `pnpm check`.

## Drafts

A piece with `draft: true` is routed, listed and rendered in development only (`pnpm dev`). Production and PR-preview builds never route or list it, and no HTML is written for it. Drafts are also removed from the built JavaScript at build time. Drafts are exempt from the `TODO:` check, so you can leave placeholders in one while you work.

## The production check

`pnpm check` validates the content (ids, dates, colours, one to three `impact` points) and fails if any published piece, or `src/content/site.ts`, still contains a string starting with `TODO:`. The contact email in `site.ts` is set, so the check passes until a new placeholder is added. The production workflow (`.github/workflows/production.yml`) runs it, so placeholders cannot ship to production. The `deploy.yml` and `pr-preview.yml` workflows do not run it.

## Pull request checks and the commit hook

- **CI** (`.github/workflows/ci.yml`) runs on every pull request: a frozen-lockfile install, then `pnpm lint`, `pnpm test`, `pnpm build`, `pnpm check` and `pnpm check:agents`. Its single job is named `CI`, which is the check name a branch protection rule requires. CI does not gate anything by itself: PR Preview and the production deploy run independently, so require `CI` in branch protection to block a merge on a failure.
- **PR format** (`.github/workflows/pr-format.yml`) runs on every pull request, including when the title is edited, and checks the PR title and head branch name against Conventional Commits (`scripts/check-format.mjs`). Its job is named `PR format`, so it can be required in branch protection next to `CI`. PRs opened by a bot (Dependabot, Renovate) are skipped. GitHub's own `Revert "..."` titles and `revert-<number>-...` branches are accepted.
- **Pre-commit hook** (Husky, installed by `pnpm install` through the `prepare` script) first checks the branch name (`type/short-kebab-slug`; exempt are `main`, `master`, `gh-pages`, a detached HEAD, and the branches that tools name themselves: `dependabot/`, `renovate/`, `codex/`, `claude/` and `spec/` prefixes, Claude Code's `worktree-...` and GitHub's `revert-<number>-...`; any other prefix, such as the old `setup-react` and `update-bio`, blocks the commit until the branch is renamed with `git branch -m`), then runs `lint-staged` (`lint-staged.config.mjs`), which runs Oxlint on the staged `.js`, `.jsx`, `.mjs`, `.cjs`, `.ts`, `.tsx`, `.mts` and `.cts` files, and then `pnpm check:agents` on every commit. The agent check is not a lint-staged rule because lint-staged skips deleted files, and deleting a skill or its Claude copy breaks their parity. That check reads the working tree, not the index, so an unstaged copy can satisfy it; CI is the backstop. A failure blocks the commit and leaves the changes staged. The hook does not run tests or the build; CI does. `git commit --no-verify` skips it.
- **Commit-msg hook** checks every commit message against Conventional Commits: a header like `type: description` or `type(scope): description` with one of `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert` (an optional `!` marks a breaking change), at most 100 characters, no trailing period, and a blank line before any body. It also rejects AI attribution, which `AGENTS.md` already forbids: a `Co-Authored-By` trailer naming an assistant, a line that starts with "generated with" or "generated by" and names one, or any robot-emoji line that starts that way. The scope in `type(scope):` can be any text without parentheses. Headers that git writes itself (`Merge ...`, `Revert "..."`, `Reapply "..."`, `Squashed commit of the following`, `fixup!`, `squash!`, `amend!`) pass, and the diff that `git commit -v` appends below git's cut line is ignored. Branch names are checked the same way on commit and in CI.

## Deploys and base paths

Static hosts serve real files only, so the build writes a copy of the app shell for every route: `work/index.html`, `about/index.html`, `work/<id>/index.html` for each published piece, and `404.html` (see `vite-plugins/route-html.ts`). Unknown paths such as `/work/nope` fall through to the app's Not found view.

Every path honours the Vite `base`. The GitHub workflows in `.github/workflows/` rewrite it before building, with `sed "s|base: .*|base: '<path>',|"` over `vite.config.ts`: `/` for production and `/<PR number>/` for PR previews. So `vite.config.ts` must keep exactly one line containing the text `base: `. Do not write that text anywhere else in the file, including comments.

## The home drawing

The home page draws the last 80 weeks of activity as stacked lines over the whole screen, edge to edge (`src/components/ActivityDrawing.tsx`). The lines fade with depth: the newest week is strongest and the oldest a light grey (`src/lib/depth.ts`). The newest week is cobalt and, as it stops at the last recorded day, ends in a dot (a "thumb") so the line does not look cut off. It draws in once when first on screen, each line crossing left to right in 0.7s and starting 15ms after the one behind it (oldest first, about 1.9s in all), and appears without the draw-in under reduced motion. The canvas is decorative and hidden from assistive technology. The footer's stats line is not generated from the drawing: it is hand-edited text in `src/content/site.ts` (`stats`), with rounded numbers on purpose so they do not go stale quickly, and are updated by hand when it makes sense.

**A taller page.** The home page is a screen plus room to scroll up (`PAGE_SCREENS` in `src/pages/Home.tsx`, from `scrollScreens`), and opens scrolled to the bottom. One screen holds the newest 45 weeks (`VISIBLE_ROWS` in `src/lib/plot.ts`); the older ones are above it. The header, headline and footer sit in a sticky screen-high stage and do not move, and the canvas stays screen-sized: the geometry is shifted by how far the page is scrolled up (`plotGeometry`'s `view`). Only the weeks that can be on screen are drawn. The first screen's lines draw in a stagger, oldest first, and an older week draws itself the first time it scrolls in, then stays drawn. The newest line stops 10% above the bottom, clear of the footer row. Hover waits while the page scrolls, and a pinned popover closes when you scroll. The keyboard control and the playlist panel scroll a week into view themselves, which closes nothing. In-app links to home land at the bottom too (`landsAtBottom` in `src/lib/route.ts`). The pulse is hidden while the newest line is below the screen. To show more or fewer weeks per screen, change `VISIBLE_ROWS`.

**What the drawing does, in order of discovery.** At rest it shows only the lines, a slow ring pulsing on the thumb and, on a first visit, a small hint about 2 seconds after the draw-in ("This is this week. Hover any line."; "Tap" on touch). The hint goes on the first real interaction and is remembered in `localStorage` (`src/lib/hint.ts`; storage that throws is tolerated). Hovering or tapping a line lights that week (the line nearest the pointer, kept while you move along it), dims the others a little and shows its date ("Week of Apr 27, 2025"); the week's songs appear on the line as notes. The lit line runs from cool blue at its ends to hot orange and amber at the cursor, with a soft glow of three widening strokes, and the hot spot eases after the pointer (about 70 ms, `src/lib/heat.ts`) instead of jumping; reduced motion makes it follow exactly. Hovering a note shows a card with the album cover, title, artist, album and "Added to my 2025 playlist on Apr 30, 2025". Clicking a line or a note pins a popover (`src/components/LayerPopover.tsx`) that stays until it is closed: a week shows its aggregate counts (contributions, pull requests, documents written when known) and the songs added that week; a note turns the hover card into the song's popover where it stands and shows the song, with the artist's other songs on the ridges listed under it, joined to it by thin arcs on the page (each arc draws itself out from the selected note, one after another over about 650 ms, and the partner's note appears as its line arrives; click that note, or its row, to go there, which works once it has appeared). While a popover is open the page behind it takes no hover. The hover card and the popover are one element (`LayerPopover.tsx`), so a click morphs it rather than layering one over the other: its size and position tween over 300 ms while the old content blurs out and the new blurs in, and it scales up from 0.96 and fades in over 250 ms and out over 150 ms, on `cubic-bezier(0.22, 1, 0.36, 1)` (`--layer-ease` in `src/index.css`), after the modal open/close and card resize transitions on transitions.dev. Moving along the notes swaps one card for the next without morphing. With reduced motion all of it is an instant swap. Esc steps back one level (song, week, nothing), the Close button or a press outside closes it, focus moves into it and returns on close. Hit areas are wide on purpose (`HOVER_*` in `src/lib/ridge.ts`, `MOUSE_REACH` and `TOUCH_REACH` in `src/lib/plot.ts`); on touch the first tap previews and the second opens.

**Cards.** Hovering a line shows a hovercard above it that follows the cursor (`LayerPopover.tsx`, kind `day`): the hovered day's date, "Github activity" (that day's contributions, and the week's pull requests and agent documents, labelled "this week", since only contributions are counted per day) and "Songs discovered" (the week's songs, four at most). A small glowing ball marks the cursor's spot on the lit line and the card trails it (`placeAbove` in `src/lib/readout.ts`); it fades in and rises 6 px, takes no pointer events, and goes below the line near the top edge. Under the keyboard a focused week shows the week's totals. A click pins the same layout as a popover (week, with a close button and song rows with an arrow), and a song opens the track card (back arrow, 96 px cover, title, artist, album, its total plays from the music log, the playlist year). The design is the Figma frame "Slide-Deck" 1498:3810; the icons in `public/layers/icons/` are its exports, unchanged (they carry a white square that hides the rail, so on the dark page they are inverted by CSS).

**Hover feel, the card's drawing and the playlist panel.** A line is only hoverable where it is on screen: a newer ridge's fill hides what is behind it, and `pickTarget` skips a line under a newer ridge's fill, so empty-looking space no longer lights a line that happens to be underneath. The lit line is a trail from cool to hot that stops at the marker under the cursor (`trailStops` in `src/lib/heat.ts`); the rest of the line stays an ordinary line. The hovercard sits over the middle of the day under the cursor and glides to the next day (280 ms) rather than following every pixel; its border draws itself clockwise (an animated conic gradient, `--draw`) and its content fades in a beat later. Moving between lines swaps it with no fade. In the track card, "Playlist: 2026" opens the playlist panel (`src/components/PlaylistPanel.tsx`): it slides in from the right and the page slides left by its width, a row takes you to that song's ridge and card (at 40rem and narrower the panel closes so the card is in view), and Esc closes the popover first and then the panel. The panel lists the songs added that year, newest first (`src/lib/playlist.ts`); songs before the first drawn week are not kept, so the panel says "since" that week's date for the year it falls in.

**Keyboard.** A real button, "Explore weeks with arrow keys", is the last thing on the page and is only visible while focused. With it focused, Up and Down move between weeks (up is older; the first arrow lands on the newest), Left and Right move between that week's songs, and Enter, Space or a click opens the popover (the newest week's before any arrow). After it closes, the arrows go on from the same week; a live region says what is focused, and the focused week is drawn like a hover. For each song the site stores its title, artist, album, the date it joined the playlist and its total plays, and a song's card shows all of them.

The data lives in `src/data/activity.ts`, generated by `scripts/update-activity.mjs`. Only aggregate counts are stored: each week's start date, seven daily contribution counts, a pull-request count and a count of documents written. No repository names, titles, file names or lines-changed totals. To refresh it, run `pnpm activity` and commit the changed file. Days follow this machine's time zone, so an evening run does not record tomorrow. By default it reads the account `gh` has active. With `GH_ACCOUNTS` set to a comma-separated list of signed-in `gh` logins it adds those accounts' daily contributions and pull requests together; each account's token is read from `gh` while the script runs and is never printed or stored, and the script prints only the totals. The drawing and its popovers use this data, so they show the snapshot and the site does not update itself.

### Layers on the ridges

A layer is dated things drawn on the week they fall in. Each layer is its own JSON file in `src/data/layers/` of `{ id, date, label, by?, album?, detail?, cover? }` items, plus one entry in `src/data/layers/index.ts` (its label and how items group into threads); `src/lib/layers.ts` places an item on its week and day (`bucketOf` returns a tagged result, so a later year line can be a second kind). Songs are the first layer.

`songs.json` is built from a playlist export, never edited by hand: `pnpm layers ~/Downloads/playlist-songs.json` (a `.json` file only; the iTunes `.txt` exports carry play counts and are refused). It keeps songs added on or after the first ridge week and writes only the title, artist, album, the date added, the note "Added to my YYYY playlist" and the cover file name. It never reads the export's play counts; the plays on a song's card come from the music log (see "Listening totals"). The artist is the primary name of a credit (split on " & ", "feat." and ", "), except the band names in `src/data/layers/artists.json` (`keepWhole`), which stay whole: add a band there when two of its members would otherwise be split. Songs dated before the first ridge week have no ridge and are not shipped.

Covers come from Apple's public iTunes Search API, once, by `pnpm covers` (about 20 requests a minute, so it takes minutes): each album is matched on album and artist (a second pass matches by track name for singles), and its artwork is saved as a 128 px JPEG in `public/layers/songs/`, with the matches kept in `src/data/layers/covers.json` (`null` for "no match", so a re-run only looks up what is new; `--retry-misses` tries those again; `--review <file>` writes what each album matched to). The site never calls Apple. A song without a cover shows a note instead. To refresh everything: `pnpm activity`, `pnpm covers`, then `pnpm layers <file>`.

### Listening totals

A song's card gives its total plays from the music log ("96 plays"); a song with no match says "No plays logged since" the log's first date, rather than claiming it was never played. `src/data/listening.json` is built by `pnpm listening` from `~/notes/sessions/<date>/music.log` (pass another root as an argument). It holds only the first date logged and, for each playlist song matched on title and primary artist (case, brackets and guests ignored), its total plays. No title, artist, album, or date or time of a play is written, and the script prints counts only. These numbers come from the log, not from the playlist exports, whose play counts stay unused. Refresh it with `pnpm listening` before shipping.

## The changing word

On the home page the headline's second line starts "Building with AI." and, every 5 seconds (`HOLD_MS` in `src/components/RotatingHeadline.tsx`), the first word changes to another verb, printed in with the same block-cursor and spinning-glyph effect as the work page. The verbs are `site.headline.verbs` in `src/content/site.ts` (the first is the word on load). A word comes in at random, never the one before it, and every verb shows once before any repeats; sometimes it prints in another typeface and one of five accent colours (the picking is in `src/lib/verbs.ts`, the print timing in `src/lib/flip.ts`). The headline's height never changes, and a long word in a wide face scales line two down to fit the window. Screen readers get one static sentence, "Design leader. Building with AI.", and never hear the changing word.

A "Pause motion" button in the footer stops the changes and the pulse on the newest ridge (WCAG 2.2.2) and becomes "Resume motion". It covers the looping motion only; the one-time draw-in and the hover animation are not looping. Changes also stop while the tab is hidden. With reduced motion requested the word never changes and the button is not shown.

## Agent tooling

Claude and Codex share the same skills and agents (`AGENTS.md` has the rules and the layout):

- Skills: `project-start`, `shaping`, `breadboard`, `design-spec`, `delegate`, `builder`, `pr-prep`, `pr-create`, `pr-complete`, `writing-help`. Each is written once in `.agents/skills/<skill>/`; Pilot keeps a byte-identical copy of the folder in `.claude/skills/`, so edit only `.agents/skills`.
- Agents: `builder` (writes the paths its plan lists) and `reviewer` (read-only). Shared instructions are in `.agents/agents/`, with a Claude profile in `.claude/agents/` and a Codex profile in `.codex/agents/`.
- Plans, shaping docs, breadboards and reports are written outside the repository, under `~/notes/sessions/<date>/` (or `$SESSION_NOTES_ROOT`).
- `pnpm check:agents` fails when a skill folder differs from its Claude copy (any file missing, extra or changed), or an agent pair differs in name or sandbox capability (a read-only profile must be read-only in both).

## Where the plan and design live

- Design: `~/notes/sessions/2026-10-20/plans/2026-10-20-timeline-canvas-design.md`
- Prototypes: `~/notes/sessions/2026-10-20/shaping/joshuahynes-com-mockups/`
- Implementation plan: `~/notes/sessions/2026-10-21/plans/2026-10-21-update-template.md`

## Planned

Not built yet: the opening transition and directed page sequence, pencil margin notes on work pages, photo and link items, and the typeface and phone polish.

Old: `pnpm contributions` (`scripts/update-contributions.mjs`) and `src/data/contributions.ts` are not used by the site now. They are kept for a later feature.
