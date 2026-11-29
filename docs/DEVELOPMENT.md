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
    engine.ts      Every change: completing, undo, the day-boundary reconciler,
                   boosts, the goal guardrail, vacation, skills, tasks (§5, §6, §8).
    doc.ts         The empty document, reading a stored one, and the XP audit.
    dates.ts       Local dates and ISO weeks as strings, immune to daylight saving.
  data/          The document on disk: one JSON file, written atomically.
  state/         habitual.svelte.ts runs engine changes in order and saves them;
                 ui.svelte.ts holds navigation, sheets and the toast.
  lib/           Labels, toasts for engine events, shared actions, delight.
  components/    The screens: Today, Tasks, Skills, Profile, Settings, the
                 first run, sheets and forms.
  platform/      Theme, habitual:// links (links.ts is the suite's shared file).
  i18n/          Every string, in en.ts. Another language is a new file with the same keys.
tests/unit/      The engine, schedules, curves, the catalog, the document, links.
tests/e2e/       Playwright.
```

### How a change happens

Every change goes through `habitual.run` in `src/state/habitual.svelte.ts`. It takes the latest saved document, settles any days that ended since (`reconcile`), applies one engine function, writes the result to disk, and only then shows it. The engine functions are pure: each takes the document and the time, and returns a new document plus the events worth telling the person about (a level, a rank, a frozen streak), which `src/lib/announce.ts` turns into one toast.

The reconciler also runs on launch, on resume, when the page becomes visible, and on a 30-second tick, so midnight is noticed while the app is open.

### The ledger is the truth

Completions are append-only: Undo marks a record, never removes it. Each record snapshots what it changed (the due date, the skill's rust, the checklist), and Undo restores the snapshot of the first of today's records after the last completion still standing, so undoing in any order lands in the right state. On every load `auditTotals` re-derives all XP from the records plus overflow bonuses, so a total can't drift from its history.

## Scope of this version

The guide's roadmap has five phases. This version is **phases 1 to 3**:

- Phase 1: the data model and storage, the 14-domain catalog with cherry-picked onboarding and full custom skills and tasks, archiving, all four schedule modes with checklists, every XP formula including duration and speed bonus, both level curves with all 25 ranks, Paragon tiers, the ten Mastery Tiers, Prestige Stars and the title picker.
- Phase 2: the multi-day reconciler, the Daily XP Goal and its next-day guardrail, Streak Freezes, Vacation Mode with early refunds, token caps and overflow XP, skill rust and the zero-rust streak, weekly boosts from 2 to 7 a week, and exact same-day Undo with no retroactive logging.

- Phase 3: the persistent timer (one at a time, worked out from timestamps so it survives a restart), with a count-up display for duration and plain tasks and a par countdown with the live Speed Bonus and a penalty-free overtime for Beat the Clock; the minimum-time guardrail and the tighter-par suggestion after three runs at the cap; the Energy Filter and Quick Pick on Today; and the Boss Project engine: the weekly roll on the anti-drought curve, the weighted draw of neglected Hard tasks, the 168-hour window, Boss HP from the checklist, 2.5× XP on victory, hunt streaks, two- and four-week cooldowns, Re-Roll Tokens, and Undo of a victory.

Still to come, in the guide's order:

- Phase 4: notifications, the 134 achievements and their titles, and the analytics suite.
- Phase 5: JSON export and SHA-256-checked import, and clock-tamper safeguards. Until then, Android's own Auto Backup keeps `habitual.json`.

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
13. **No Medium fallback.** With no Hard task, the spawn waits (with a banner) and takes the first Hard task made; the guide's optional Medium fallback isn't built.
14. **A Boss can't be archived away**, nor the skill it belongs to: it is beaten or left to expire.
15. **A re-rolled Boss keeps its first spawn time** for its history and time-to-defeat; only its 168-hour window starts again.
16. **Quick Pick's lean**: +1 weight for overdue, +0.75 for due today, +0.75 for a skill At Risk or Rusty, over a base of 1. It draws from Today's overdue, due and any-time lists as filtered, and "Pick another" avoids the last pick.
17. **The timer works on any task**, so plain chores count towards timer hours; an untimed duration task can still be completed with its minutes entered by hand.

## Android

`android/` follows Ledger's: Android 10 and later, R8 on release builds, the release key from `android/keystore.properties` or the `HABITUAL_KEYSTORE…` environment, and the version from the tag (`-PhabitualVersion`). The manifest registers `habitual://` and declares the sibling apps' schemes. `HabitualAppTest` drives the real WebView through the first run and checks the document survives a restart. The "Full checks" workflow builds both APKs and runs the emulator tests; it runs only when started by hand.
