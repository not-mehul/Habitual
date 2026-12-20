# Developing Habitual

Habitual follows [`habitual_functional_build_guide.md`](../habitual_functional_build_guide.md) for what it does and [dusk-dawn's `style.md`](https://github.com/not-mehul/dusk-dawn/blob/main/style.md) for how it looks and behaves. It is built like Ledger: Svelte 5 and TypeScript, Vite, Capacitor 8 for Android, and the `dusk-dawn` package (pinned at `v3.4.0`) for tokens, fonts, shared components and the colour checks.

## Requirements

- Node 22.12 or later (`.nvmrc`)
- JDK 21 and the Android SDK, for the Android build only

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | The web build at `localhost:5173`, for UI work. In the browser, storage is IndexedDB through `@capacitor/filesystem`. |
| `npm run check` | Contrast in both themes, no literal colours, ESLint, `svelte-check` and the unit tests. CI runs it on every pull request. |
| `npm test` | The unit tests (Vitest), mostly the rules engine. |
| `npm run test:e2e` | A production build, then Playwright in Chromium at Pixel 7 size: the main flows, axe in both themes, and 200% text. |
| `npm run test:visual` | A production build, then a screenshot of every main screen in Dusk and Dawn, compared with `tests/visual/screens.spec.ts-snapshots/`. Not in CI: fonts and anti-aliasing differ between machines, so run it here before and after UI work. |
| `npm run test:visual:update` | The same, recording new screenshots. Use it only for a change you meant, and look at the new images before committing them. |
| `npm run icons` | Renders every launcher icon from `assets/icon-source.svg`. |
| `npm run android` | Build, sync and open Android Studio. |

## Layout

```
src/
  domain/        The rules, with no UI and no storage: tested directly.
    types.ts       The data model (guide §2).
    progression.ts XP formulas, level curves, ranks, mastery, prestige, titles (§3).
    schedule.ts    The four scheduling modes and their next due dates (§8.1).
    catalog.ts     The fourteen starter domains and their tasks (§4).
    timer.ts       The persistent stopwatch and its live readings (§8.2.1).
    boss.ts        The Boss Project engine: roll, draw, expiry, victory, re-roll (§7).
    filters.ts     The Energy Filter and Quick Pick (§8.2.3–4).
    facts.ts       Everything the achievements and analytics count, in one pass.
    achievements.ts The 138 accomplishments, each a target over one fact (§10).
    titles.ts      Rank and achievement titles (§3.4).
    analytics.ts   The analytics suite (§11).
    notifications.ts The notification plan, with quiet hours (§9).
    backup.ts      The portable save file: envelope, checksum, reading and restore (§12.1).
    engine.ts      Every change: completing, undo, the day-boundary reconciler,
                   boosts, the goal guardrail, vacation, skills, tasks (§5, §6, §8).
    doc.ts         The empty document, reading a stored one, and the XP audit.
    dates.ts       Local dates and ISO weeks as strings, immune to daylight saving.
  art/           The artwork: glyphs.ts (one engraved glyph per rank and per
                 badge family) and art.ts, which strikes each medal and rank
                 emblem as SVG from them (see "The artwork" below).
  data/          The document on disk: one JSON file, written atomically.
  state/         habitual.svelte.ts runs engine changes in order and saves them;
                 backup.svelte.ts backs up to the chosen folder (as Ledger's);
                 ui.svelte.ts holds navigation, sheets and the toast.
  lib/           Labels, toasts for engine events, shared actions, delight,
                 the badges nearest to winning (badges.ts) and the widgets'
                 lines (widgetData.ts).
  components/    The screens: Today, Tasks, Skills, Profile, Settings, the
                 first run, sheets and forms. task-form/ holds the task form:
                 one component per step, sharing one TaskDraft.
    ui/            Small shared pieces: Art, Medal, SectionHead, Sheet,
                   Stepper, DateField, EmptyState, Icon, Modal.
  styles/        app.css imports one file per area (base, rows, today,
                 skills, profile, sheets, badges, art…).
  platform/      Theme, habitual:// links (links.ts is the suite's shared file),
                 the notification sync (@capacitor/local-notifications), and
                 the home-screen widgets (widget.ts).
  i18n/          Every string, in en.ts. Another language is a new file with the same keys.
tests/unit/      The engine, schedules, curves, the catalog, the document, links.
tests/e2e/       Playwright.
tests/visual/    Screenshot tests of every main screen (npm run test:visual).
```

### How a change happens

Every change goes through `habitual.run` in `src/state/habitual.svelte.ts`. It takes the latest saved document, settles any days that ended since (`reconcile`), applies one engine function, writes the result to disk, and only then shows it. The engine functions are pure: each takes the document and the time, and returns a new document plus the events worth telling the person about (a level, a rank, a frozen streak), which `src/lib/announce.ts` turns into one toast.

The reconciler also runs on launch, on resume, when the page becomes visible, and on a 30-second tick, so midnight is noticed while the app is open.

### The ledger is the truth

Completions are append-only: Undo marks a record, never removes it. Each record snapshots what it changed (the due date, the skill's rust, the checklist), and Undo restores the snapshot of the first of today's records after the last completion still standing, so undoing in any order lands in the right state. On every load `auditTotals` re-derives all XP from the records plus overflow bonuses, so a total can't drift from its history.

## Writing the UI

**Four text roles.** Every piece of text is one of these; reach for the role, not a new size.

| Role | Looks | Classes | For |
|---|---|---|---|
| Title | Serif, upright | `t-page-title`, `t-section-heading`, `t-card-title`, `t-stat` | A screen, a card or sheet, a big number. |
| Body | Sans | `task-title`, `t-body-small`, plain text | What a task or sentence says. |
| Meta | Mono, small, normal case | `t-data-small`, `task-meta` | When, how much, which skill. |
| Label | Mono, spaced capitals | `SectionHead`, `t-field-label` | The name of a list or a field. Never a sentence. |

Two dusk-dawn voices stay, in few places: the italic serif hint (`t-hint`), for one line of help under a control or an empty list, and the tagline. Buttons stay in capitals, as in every suite app.

**Shared pieces** in `components/ui/`:

- `SectionHead` is the heading over every list: a title, a count, anything small after it (`extra`), `tone="danger"` for the one red count on a screen (Today's Overdue), and, given `ontoggle`, the button that folds the list with a chevron and `aria-expanded`.
- `Sheet` takes `actions` (small icon buttons in its header, such as Edit) and `footer` (the one main action, with at most one secondary beside it, held at the sheet's foot while the body scrolls). A destructive or rare action (Archive) is a quiet `text-action` line at the end of the body, not a button. The task, skill, catalog and form sheets work this way.
- `link-action` is an inline action inside a field ("+ New skill"): a word in amber, not another button.
- `Medal` is one badge in a `ul.medal-grid`: its art, its name and where it stands; pressing it opens the badge's card.
- `Art` draws one medal or rank emblem at any size (see below).

**Today**, top to bottom: a greeting and the date (the tagline only until the first task is done); the goal ring with the XP inside, the streak, freezes and boosts as one labelled strip, and the level; notices; the Boss Project, marked by a thin red edge, its title opening it and the timer its one button; the Filter and Quick pick chips; Overdue (only when something is, quiet, with a red count); To do today; Any time (folded while anything is due, unless opened); the week ahead (folded); Done today.

**Task rows** carry one line under the title: the skill's icon (its name is there for screen readers and as a tooltip; left out on Tasks, which is grouped by skill), a pill only for Hard work, and when the task is due or how it repeats. **Tasks** has a search over titles and notes, and its skill headings stay under the tab bar while their lists scroll (`SectionHead sticky`, backed edge to edge once stuck, as the tab bar is). Ticking a task off gives a light haptic tick on the phone, a fuller one when the moment is celebrated (`platform/haptics.ts`, `@capacitor/haptics`).

**Profile** looks forward: the rank and the next one, the tokens as four small chips (each opens what it is, in an `InfoSheet`), a "Your plan" row that opens `PlanSheet` (the Daily XP Goal, Vacation Mode and the title worn), the badges won and nearly won, the ranks in a strip, and the record, showing only figures that have begun. The badge cabinet picks a category from one sideways-scrolling row of chips (`short` names, with counts), with the full name over the grid.

**The first run** keeps its way forward in dusk-dawn's docked `.action-bar`: Back or Start empty, a count of what is chosen, and Next or Begin.

**Insights** shows a few numbers per section in a compact grid (`stat-grid is-compact`, as many columns as tiles), with the rest in a line of words; a section with nothing yet to say (time without the timer, Boss Projects before the first, records before any) is left out. Under a week of active days it says to come back after a week and shows only the year, XP and skills. While its code loads (it is split out of the main bundle), dusk-dawn's `LoadingIndicator` holds its place.

**Styles** live in `src/styles/`, one file per area, imported in order by `app.css`. A rule used by two areas goes in `base.css`.

**Before and after UI work**, run `npm run test:visual`. A change you meant shows as failing screenshots: look at them in `test-results/`, then record them with `npm run test:visual:update`.

## The artwork

Every Milestone Rank and every achievement has its own piece, drawn as SVG by `src/art/art.ts` and shown by `components/ui/Art.svelte`:

- **Medals.** The frame says the rarity: a beaded Bronze coin, a Silver hexagon, a scalloped Gold rosette, a twelve-pointed Platinum star, and a rayed Mythic star lit in an aurora of amber, coral and sage. The glyph in the middle says the family (a flame for streaks, a stopwatch for speed, swords for Bosses; 50 glyphs in all), the ribbon says the target in its unit (`30D`, `100H`, `L50`, `2.5K`), and a guilloché rosette engraved behind the glyph is seeded from the achievement's id, so no two medals are the same.
- **Rank emblems.** The shape says the era: a beaded seal (Foundations, bronze), a winged disc (Momentum, silver), a shield in laurels (Stewardship, sage), a crowned star (Mastery, gold) and a radiant sun (Legacy, aurora). Each of the 25 has its own glyph, from a blank tablet at Fresh Slate to infinity at Eternal Habitual, pips for its place in the era, and its numeral on a ribbon.
- **Locked and won.** A piece not yet won keeps its metal, dimmed (`.art.is-locked`: half the colour, four-fifths the light), so a Gold waiting reads as Gold and looks worth having, with an amber ring for how far along it is. A hidden feat is plain stone with a question mark until found.
- **Ribbons** carry lettering too small to read under 96px, so `Art` leaves the ribbon off below that size (`ribbon: false`); the widgets and the cards keep it.
- **Colours** are only `var(--art-…)`, mapped in `styles/art.css` to the theme's tokens. Every piece carries `data-theme="dark"`, so the metals are the Dusk ones in either theme, as a coin looks the same on any table.
- **The reveal.** A new rank, and every badge rarer than Bronze, is struck in its own card the moment it is won (`ArtCard.svelte`), one after another if several come at once. Bronze badges, which come often early on, are told by the toast. Any medal or emblem opens the same card to say what it takes, how far along it is and what it gives.

`tests/unit/art.test.ts` checks that all 25 emblems and 138 medals are distinct, that every achievement has a family glyph, and that no piece uses a literal colour.

## Widgets

Two home-screen widgets, on Android only:

- **Today** (3×2): today's XP against the goal with its meter, the streak, and the next three tasks due, overdue first.
- **Rank & badges** (4×2): the rank's emblem, its title and era, the way to the next level, and the badge nearest to being won with its medal and progress.

`src/platform/widget.ts` sends them their lines (`lib/widgetData.ts`) after every save, on launch and on resume, only when something changed. The art is the app's own SVG, painted to PNG in the WebView: each `var(--art-…)` is resolved from a probe and the image drawn to a canvas, with a locked medal dimmed and ringed as in the app. On the Android side `HabitualWidgetPlugin.java` keeps the lines in SharedPreferences and the PNGs in the app's files, so the widgets draw without the app running; `TodayWidget` and `RankWidget` lay them out in Dawn or Dusk colours (`values/widget_colors.xml`, `values-night/`). Tapping Today opens the app; tapping Rank & badges opens the profile (`habitual://profile`, an action only this app's own widget sends; any other unknown action still opens Today).

## Scope of this version

The guide's roadmap has five phases. This version is **all five**:

- Phase 1: the data model and storage, the 14-domain catalog with cherry-picked onboarding and full custom skills and tasks, archiving, all four schedule modes with checklists, every XP formula including duration and speed bonus, both level curves with all 25 ranks, Paragon tiers, the ten Mastery Tiers, Prestige Stars and the title picker.
- Phase 2: the multi-day reconciler, the Daily XP Goal and its next-day guardrail, Streak Freezes, Vacation Mode with early refunds, token caps and overflow XP, skill rust and the zero-rust streak, weekly boosts from 2 to 7 a week, and exact same-day Undo with no retroactive logging.

- Phase 3: the persistent timer (one at a time, worked out from timestamps so it survives a restart), with a count-up display for duration and plain tasks and a par countdown with the live Speed Bonus and a penalty-free overtime for Beat the Clock; the minimum-time guardrail and the tighter-par suggestion after three runs at the cap; the Energy Filter and Quick Pick on Today; and the Boss Project engine: the weekly roll on the anti-drought curve, the weighted draw of neglected Hard tasks, the 168-hour window, Boss HP from the checklist, 2.5× XP on victory, hunt streaks, two- and four-week cooldowns, Re-Roll Tokens, and Undo of a victory.

- Phase 4: the notification sync, which cancels and reschedules every local notification a moment after any change (the daily nudge for a month ahead, skipped once the goal is met and on vacation days; rust warnings at two days and one day left, moved past vacation days; task reminders on their due date; the Boss spawn alert and its 24-hour warning; quiet hours deferring anything inside them), with all five categories switchable in Settings; the achievement engine, with every accomplishment in the guide's tables in 12 categories and 5 rarities, hidden feats masked until found, Titles added to the picker and Re-Roll Tokens latched; the badge cabinet; and Insights: the year's heatmap, XP by window and rolling average, by skill, effort and schedule, timer and speed telemetry, the weekday and time-of-day patterns, the most done and most boosted tasks, streak, rust and token survival, Boss and badge telemetry, and the personal records.

- Phase 5: backup as Ledger has it (one `habitual-backup.json` in a folder the person picks, backed up daily, weekly, monthly or only by hand, when the app opens or comes back; Back up now, change folder, stop, and a status line), a dated copy to save or share, and restore from a file or the folder through a preview, with the guide's envelope (app name, schema version, SHA-256 checksum of the payload, summary) checked first; and the clock safeguards: a clock set more than a day back pauses settling and logging until it catches up, a westward flight across midnight logs into the first open day, and a timer never counts negative time.

## Where Habitual reads the guide differently

Each of these is a judgement call, made where the guide is silent, ambiguous or inconsistent. They are easy to change.

1. **The catalog has 120 tasks.** The guide's introduction says 126, but its tables list 120; the app ships exactly the tables.
2. **Fixed recurrences that aren't calendar rules.** "Every 2–3 days" (Fixed) is Monday, Wednesday and Friday; "Every 3–4 days" and "Twice weekly" are Monday and Thursday; "Monthly (End)" is the 31st, clamped to the month's end; "Yearly (Feb)" is 1 February. Plain "Weekly" chores are spread over the week rather than all landing on one day.
3. **A changed goal applies from the next day.** §6.1 step 1 applies a pending goal "at the start of date D", which would apply a goal changed on day D to day D itself, against §6.2. The pending goal carries the date it starts (`pendingDailyXPGoalFrom`) and applies from then.
4. **A Streak Freeze isn't spent on a streak of 0.** Case C of §6.1 would spend one on any missed day; with no streak to protect, the day is simply Missed.
5. **Long rolling tasks are spread out at first.** A new catalog task on a rolling interval over 7 days starts due somewhere in its first interval, so a fresh catalog doesn't fall due all on day one. Hand-made rolling tasks start due on the date chosen (today by default).
6. **Untimed duration tasks ask for their minutes**, starting from the task's usual time. Catalog tasks get a usual time from their tier (10, 25 or 60 minutes) until the person sets their own.
7. **"Era Title" ranks** (XIV, XX, XXV) are marked as such; the guide names no separate title for them.
8. **Undo restores a boost** to its task rather than refunding the slot, so the task is exactly as it was; if the task has been boosted again since, the slot is refunded instead.
9. **Ending a vacation early keeps today**: today stays a vacation day and the whole days after it are refunded.
10. **Archiving a skill** hides its tasks and stops its rust; restoring it starts its freshness window afresh.
11. **One Boss roll on return.** After weeks away, the first new week rolls once; the weeks missed don't each roll, or count as dry.
12. **The first week is a grace week.** The roll for the week of the first run is spent, as a dry week, so no Boss arrives before the person has settled in.
13. **Medium fallback is a setting.** With no Hard task, the spawn waits (with a banner) and takes the first Hard task made. The guide's optional Medium fallback is the setting "Medium Boss Projects", off by default; on, a Medium task can be drawn when no Hard one is there (see 49).
14. **A Boss can't be archived away**, nor the skill it belongs to: it is beaten or left to expire.
15. **A re-rolled Boss keeps its first spawn time** for its history and time-to-defeat; only its 168-hour window starts again.
16. **Quick Pick's lean**: +1 weight for overdue, +0.75 for due today, +0.75 for a skill At Risk or Rusty, over a base of 1. It draws from Today's overdue, due and any-time lists as filtered, and "Pick another" avoids the last pick.
17. **The timer works on any task**, so plain chores count towards timer hours; an untimed duration task can still be completed with its minutes entered by hand.

18. **There are 138 achievements.** The guide says 134 plus 14 hidden, but its tables list 138, 14 of them hidden; the app ships exactly the tables.
19. **Unlocked stays unlocked.** An undo never takes a badge back, and its reward is latched, so a redo never pays twice.
20. **Feats count today as it stands**: Day One unlocks the moment the goal is met, and streak feats use the live streak. Bullseye waits for the day to end, since it needs the day's final total.
21. **Notification settings live in the app's settings** rather than the profile. The five categories are the nudge, rust warnings, task reminders, Boss alerts, and quiet hours. Defaults: nudge at 19:00, quiet from 22:00 to 07:00, rust warnings at 09:00.
22. **Alarms are inexact.** An exact alarm would make Android open its "Alarms & reminders" screen on every sync; a nudge a few minutes late does no harm.
23. **The Boss spawn alert is sent as it spawns**, which is always while the app is open (spawns happen when it settles the week); its 24-hour warning is scheduled.
24. **Seasons** for Four Seasons are the northern meteorological ones: December–February, March–May, June–August, September–November.
25. **Full Battery Drain** is checked as it happens: on a Monday to Wednesday, every boost of the week spent on a completion.
26. **The heatmap** covers 53 weeks, with "below goal" as the lightest step of its single amber ramp (validated in both themes). The goal rate leaves vacation days out, and counts today only once its goal is met.
27. **Time to defeat a Boss** runs from its first spawn, so a re-roll doesn't reset it.
28. **Safe & Sound** unlocks with the first backup: to the folder, or a copy saved or shared.
29. **A backup doesn't merge phones.** Ledger's folder merges entries from every phone that backs up to it; Habitual's streak, tokens and day-by-day reckoning belong to one phone (§1), so its backup is one phone's copy. An automatic backup never writes over a newer backup made on another phone; Settings offers to restore it here, or to back up over it on purpose. The file carries the device id that made it.
30. **The checksum is over `JSON.stringify(payload)`**, compact, in the order written; the file itself is pretty-printed. The `summary` is a label for people and is not trusted: the preview counts from the payload.
31. **Device settings stay with the phone.** The backup folder, its record and the device id are never written to the file, and a restore keeps this phone's. Theme and notification choices travel with the backup.
32. **A restore keeps what it replaces** as `habitual.before-restore-<time>.json` in the app's storage, so a mistaken restore can be recovered by hand.
33. **A bare `habitual.json` restores too** (a file set aside as unreadable, say), shown in the preview as having no checksum.
34. **Flying west across midnight** can make the local date go back to a day already settled; completions then belong to the first open day, so nothing is logged into a finished day (§8.3), and they can be undone on that day.

### Beyond the guide

These go past what the guide asks for, to keep the app working for people who drift away, stay up late, or can't do a chore on its day.

35. **Everything is planned a month ahead.** The plan is only remade while the app runs, and Android keeps scheduled alarms across a restart, so the nudge (the guide says a week), rust warnings and task reminders reach 30 days out. A Fixed task's reminder is planned on each of its next days (up to 8), not just the one it is due on. The plan holds at most 200 alarms, well inside Android's 500 an app.
36. **Come-back nudges.** On the 2nd, 4th, 7th, 14th, 21st and 28th day after the last completion, the day's nudge says how long it has been instead of how much XP is left. They belong to the daily nudge's switch.
37. **The day can end after midnight.** Settings › Day ends at (midnight to 4am): until then, the small hours count as the day before, for completions, settling, the streak, the week and every alert. A notification at a time before then lands in those small hours, on the next calendar date. Changing it never reopens a settled day: the first open day still takes what's done.
38. **Skip** lets a due Fixed or Rolling task go this time: no XP, no record, and it falls due as if done today (its next calendar day, or a whole interval on). The skill still rusts and the day's goal still counts, so a skip is never a shortcut.
39. **Snooze** moves any task with a due date (due today, overdue or due tomorrow) to tomorrow, next Monday or a day picked; done on that day, a Fixed task carries on from its own calendar. Skip and Snooze both offer Undo, which puts the due date back.
40. **Ticking off on the widget.** The Today widget lists up to three tasks due, overdue first, each with a circle. A tap on the circle is kept by an unexported receiver (`WidgetTicks.java`) with the moment of the tap; a second tap takes it back. Habitual's reckoning lives in its own code, so the app counts the ticks the next time it opens or comes back, before it settles the days since: each completes at the moment it was ticked, so a tick at 23:50 counts for that day. A tick that can't count any more (the task archived or gone, a clock set back, a scheduled task already done that day) is let go. A duration task ticked this way is credited its usual minutes. Tapping a task's name opens it.
41. **Reminder buttons.** A task reminder has Done and Tomorrow. Each opens the app and does it in view, with Undo; Done on a task with minutes to enter asks for them, as on Today, and Done on a scheduled task already done today only says so.
42. **Links only open screens.** Besides `open`, the widget and the long-press shortcuts send `habitual://profile`, `task?id=`, `pick` (Quick Pick), `new` (a new task) and `insights`. None changes anything, so a link from any app or web page is harmless; anything that changes data goes through the unexported receiver or the app's own notifications.
43. **The week in review** (`src/domain/review.ts`): as a new week begins, last week is offered once on Today, if something was done in it: its XP against the week before, each day as it was settled, goal days out of the days that counted (not on vacation, not before Habitual began), tasks, minutes, the best day, the skills most worked and any Boss Project that ended; then this week: skills At Risk or Rusty, and the boosts to spend. Any lived week is there from Insights, nothing done or not. `lastReviewedWeek` keeps it to once.
44. **A task's record** in its sheet: times done, weeks in a row with it done (this week still counts while it's open, so a run stands until a whole week passes without it), the last 30 days, the average time of timed runs and, for Beat the Clock, the best; and the last twelve weeks as a calendar.
45. **How Habitual works**, from the Profile: one short section per idea. **One-time tips** on Today the first time a Boss Project spawns and a Streak Freeze is spent, each opening the guide at its section; `seenTips` keeps them to once. Rust already has its own notice on Today, so it has no tip.
46. **Pinned tasks** (`pinned`) stay at the top of their group on Today and in Tasks, pinned first and then as before, with a pin by the name. Pinning is from the task's sheet and changes nothing else.
47. **Up to three reminders** a task (`reminderTimes`, sorted, no repeats, in `src/domain/engine-input.ts`), each its own notification on the days it falls due. An older document's single `reminderTime` becomes a list of one.
48. **The completions as CSV**, from Backup: one row per completion that wasn't undone, oldest first, with the date, time, task, skill, effort, schedule, minutes, XP and whether it was timed, boosted, a Boss or Quick Picked. A field is quoted when it needs it, and one that starts with `=`, `+`, `-` or `@` gets a leading `'`, so a spreadsheet never runs it as a formula. It's for reading elsewhere; the JSON backup is still the one to restore from.
49. **Medium Boss Projects** (`bossMediumFallback`, Settings): off, the Boss is only ever Hard, as the guide has it. On, and only when there's no Hard task to draw, a Medium one can be the Boss.
50. **Motion** (`src/lib/motion.ts`, `src/styles/motion.css`), all one-shot and all off under reduced motion (Svelte transitions run in no time, flourishes and keyframes are skipped), with the toast still saying what happened:
    - A row's check fills and draws its tick the moment it's pressed; the XP floats up from it (hidden from screen readers) with a small puff, or the milestone's flurry instead when the completion earns one.
    - A row leaving a list folds up, ease-in and inert on its way; one arriving (Undo, a record joining Done) rises in, and a new Done row draws its tick.
    - The number in the goal ring counts up as the ring fills; the dial does a `tada` as the goal is met, the streak beats as it grows, the freeze and boost counts pop when they change, the level badge does a `tada` at a new level, and the level and Boss HP meters fill on the slow spring.
    - The Boss Project panel scales in when it spawns and out when it's beaten; its icon wiggles as its HP drops, and a re-roll flips it. Another Quick Pick flips its card; a sub-task ticked pops.
    - With the day's due work all done, Today says so with a small sage tick growing in.
    - Lists settle in one after another the first time they appear in a session (`staggerOnce`), never on a return to the tab. Flourishes play on a change only, never on the first draw.
    - The check's hover tick is for fine pointers only, so a sticky hover on a phone doesn't show a tick on the row that slides up under the finger.
51. **Check-ins** (`src/domain/checkin.ts`, words in `src/lib/checkinWords.ts`): persuasive by being specific, not loud, in the voice of style.md §12 (no exclamation marks, no emoji). Each names the one task that best closes the day's gap (work due first; then what meets the rest of the goal in the fewest minutes; else the most XP a minute; the quickest task for a morning or a welcome back), with its minutes and the XP it would earn now, and says what rides on the day. Each kind has three wordings, chosen by the date, so a nudge still reads fresh on its thirtieth day.
    - **On Today**, a card under the day's panel: the morning plan (before noon, nothing done yet), a check-in on progress, the last call (the day's last three hours, with a streak or the XP already earned at stake), or a welcome back (two or more days without a completion). It gives the stakes in a line (on a last call, whether a Streak Freeze would cover the night), the suggested task as a row that opens it, and Start timer and Mark done. Later hides it until the day or the kind of check-in changes (`checkInHidden`). Nothing shows once the goal is met, on vacation, or with no tasks.
    - **The daily nudge** names the task and the streak riding on today; later days' nudges, planned ahead, don't promise a streak that isn't known yet.
    - **The morning plan** (`morningPlan`, at `morningPlanTime`, 08:30 by default): what's due and about how long it takes, with the quickest way in; only on days with something due, today and tomorrow, and not after a quiet spell (the come-back nudges speak then).
    - **The last call** (`lastCall`): three hours before the day ends (21:00 when days end at midnight), today, and tomorrow once today's goal is met, while a streak (or today's XP) rides on it; it says when a Streak Freeze isn't there to fall back on. If quiet hours would hold it, it comes half an hour before they begin; within an hour of the nudge, it's left out.
    - Come-back nudges suggest the smallest step; rust warnings the quickest task in the skill; task reminders their minutes and XP; the Boss warning its XP.
    - Check-in notifications carry Done and Start timer for the task they suggest; a tap on any notification about a task opens it.

## The data format

`habitual.json` in the app's private storage is the whole document (`src/domain/types.ts`), written through a temporary file and renamed over the real one, as Ledger does; an unreadable file is moved aside rather than overwritten. `schemaVersion` is 1. `migrate()` in `src/domain/doc.ts` reads any older or partial document, filling defaults, and refuses a newer one.

A backup (`habitual-backup.json`, or `habitual-backup-YYYYMMDD-HHMM.json` for a saved copy) is the guide's envelope:

```json
{
  "appName": "Habitual",
  "schemaVersion": 1,
  "exportedAt": "2026-11-28T21:49:00.000Z",
  "deviceId": "…",
  "checksumSHA256": "<sha-256 of JSON.stringify(payload)>",
  "summary": { "profileLevel": 42, "milestoneRank": "Rhythm Keeper", "totalProfileXP": 44210, "currentStreak": 87, "skillCount": 9, "completionCount": 1142, "achievementsUnlocked": 48 },
  "payload": { "userProfile": {}, "skills": [], "tasks": [], "activeTimer": null, "bossProjectState": {}, "bossProjectHistory": [], "completionRecords": [], "dailySummaries": [], "achievements": {}, "settings": {} }
}
```

Restoring checks the app name, the checksum and the schema version, shows the preview, keeps a copy of what is there, swaps the document in, then settles its days and reschedules the notifications.

## Android

`android/` follows Ledger's: Android 10 and later, R8 on release builds, the release key from `android/keystore.properties` or the `HABITUAL_KEYSTORE…` environment, and the version from the tag (`-PhabitualVersion`). The manifest registers `habitual://` and declares the sibling apps' schemes. `HabitualWidgetPlugin.java`, `TodayWidget.java` and `RankWidget.java` are the widgets, modelled on Ledger's. `FolderSyncPlugin.java` is Ledger's folder plugin, unchanged but for its package and the JSON MIME type of a new backup file. `HabitualAppTest` drives the real WebView through the first run and checks the document survives a restart. The "Full checks" workflow builds both APKs and runs the emulator tests; it runs only when started by hand.
