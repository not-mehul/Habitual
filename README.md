<p align="center"><img src="assets/icon-source.svg" width="96" height="96" alt=""></p>

<h1 align="center">Habitual</h1>

<p align="center"><em>The upkeep of a life, kept as a long game.</em></p>

<p align="center">
  Android 10+&nbsp;·&nbsp;MIT&nbsp;·&nbsp;Created by <strong>Mehul Sen</strong>
</p>

---

Habitual turns chores, life admin and long-term maintenance into a slow, multi-year progression: skills that level up as you look after each part of life, a 250-level profile with 25 Milestone Ranks, a daily XP goal with a streak, and skills that rust gently when left alone. Everything stays on the phone: there are no accounts and no network calls.

The full product spec is [`habitual_functional_build_guide.md`](habitual_functional_build_guide.md). This version covers all five of its phases. [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) lists what is built, what comes next, and the few places the app reads the guide differently.

## Features

### Keep up with life

- **A starter catalog** of 120 tasks in fourteen parts of life, from the kitchen and laundry to finances, the car, the garden and emergency readiness. Pick whole domains or single tasks on the first run, or add more from the catalog later. Everything can be edited.
- **Your own skills and tasks**, each task Easy, Medium or Hard, on one of four schedules: every few days after it was last done, on set calendar days (daily, some weekdays, every few weeks, a day of the month, quarterly or yearly), any time, or just once.
- **Time that counts.** A task can earn 2 XP a minute on top of its tier, or only for its minutes (reading, reflection), capped at three hours.
- **Checklists** inside a task, kept between sessions and reset for the next round.
- **A built-in timer** that survives closing the app. Beat the Clock counts down to a par time with the bonus still on offer, then turns to an overtime with no penalty; after three runs at full speed it suggests a tighter par.
- **Low on energy?** Filter Today to the easy and short, to what is due, or to the skills that need polish, and let **Quick Pick** choose.
- **Overdue never piles up.** A missed calendar task waits as one overdue task, not a heap of copies.

### Play the long game

- **Skills level up** on their own curve, through ten Mastery Tiers from Initiate to Virtuoso, with Prestige Stars past Level 100.
- **The profile levels up** through 25 Milestone Ranks in five eras, from Fresh Slate to Eternal Habitual at Level 250, then Paragon tiers without end. Every rank unlocks its title for good.
- **A daily XP goal and its streak.** A change to the goal starts the next day, so today's target stays fair.
- **Streak Freezes** keep a streak through a missed day, **Vacation Days** pause it and the rust for a trip, and **weekly boosts** give one completion 1.75× XP. Freezes and Vacation Days are earned at streak milestones; boosts refill every Monday and grow with rank. A token earned at its cap becomes XP instead.
- **Boss Projects.** About once a month, a neglected Hard chore becomes the week's Boss: beat it inside 168 hours for 2.5× XP, chip at its HP with its checklist, or spend a Re-Roll Token to draw another. Let it run out and nothing is lost but the hunt streak.
- **138 achievements** in twelve categories and five rarities, from Day One to a thousand-day flame, with fourteen hidden feats to stumble on. Many unlock a Title to wear, and the rarer ones a Re-Roll Token.
- **Every badge and rank is its own piece of art.** Medals are struck in bronze, silver, gold, platinum and an aurora-lit mythic, each with its own engraving; rank emblems grow from a bronze seal to a radiant sun across the five eras. Those still to win wait in dim metal with a ring showing how close you are, and a new rank or rare badge is revealed in its own card the moment it's won.
- **Skill rust, softly.** A skill left alone past its freshness window turns Rusty. Nothing earned is lost; any task in it polishes it again.
- **Same-day Undo** reverses a completion exactly, and nothing can be logged for a day gone by.
- **Days settle themselves.** Open the app after a week away and each missed day is worked out in order: streak, freezes, rust and all.

### On the home screen

- **Two widgets.** *Today* shows the XP goal, the streak and what's due next; *Rank & badges* shows your rank's emblem, the way to the next level and the badge you're nearest to. Both follow Dusk and Dawn with the phone.

### See the pattern

- **Insights**: the year as a heatmap, XP by window, skill, effort and schedule, timer and speed figures, the days and hours you get things done, streak and rust survival, Boss records, badges by rarity, and your personal bests.
- **Reminders that know the rules**: a nudge only while the goal is open (never on vacation), a warning when a skill has two days and then one before rust, a reminder on a task's due date, and a day's notice before a Boss runs out, all held until quiet hours end.

### Keep it safe

- **Backup to a folder.** Pick a folder that Google Drive, Nextcloud or Syncthing keeps in sync, and Habitual keeps one file there, `habitual-backup.json`. It backs up daily, weekly or monthly as the app opens, or only when you tap **Back up now**, and Settings shows when it last did. It never writes over a newer backup from another phone on its own.
- **Save a copy** as a dated file, to keep or send anywhere.
- **Restore** from a file or the folder. Every backup carries a checksum, so a damaged file is refused, and a preview shows the backup beside what is on the phone before anything is replaced; what was there is kept too, just in case.
- **Honest days.** Nothing can be logged for a day gone by, and a clock set back pauses Habitual until it catches up.

### Make it yours

- **Dusk and Dawn themes**, or follow the system.
- **A little delight**: laurels for a met goal or a new rank, and three easter eggs, counted in Settings. All of it respects reduced motion.

## Private by design

Habitual makes no network calls. Your data is one file in the app's private storage. It leaves the phone only as a backup in the folder you chose, or a copy you share.

## The Dusk & Dawn apps

Habitual is one of the apps by Mehul Sen that share one design system, [Editorial Dusk & Dawn](https://github.com/not-mehul/dusk-dawn), and a common link scheme: `habitual://open` brings it to the front.

| App | What it is for |
|---|---|
| [Waymark](https://github.com/not-mehul/Waymark) | Your whole trip, offline: flights, stays, plans and costs on one timeline |
| [BookShelf](https://github.com/not-mehul/BookShelf) | Books, films, shows and the lines worth keeping |
| [Ledger](https://github.com/not-mehul/Ledger) | A record of cities, scored on what matters to you |
| [Rosetta](https://github.com/not-mehul/Rosetta) | A quiet library and reader for books, papers and notes |
| [Mise](https://github.com/not-mehul/Mise) | Recipes from anywhere, cooked one step at a time |
| [Habitual](https://github.com/not-mehul/Habitual) | The upkeep of a life, kept as a long game |

## Build from source

Svelte 5 and TypeScript, built by Vite, in a Capacitor 8 app for Android. You need Node 22.12 or later, JDK 21 and Android Studio.

```sh
npm install
npm run dev          # the web build, for UI work and tests only
npm run check        # tokens, lint, types and unit tests
npm run test:e2e     # the production build in Chromium at phone size
npm run test:visual  # screenshots of every screen, both themes, against the recorded ones
npm run android      # build, sync and open Android Studio
```

[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) covers the layout, the rules engine and the tests. [RELEASING.md](RELEASING.md) covers signed releases.

## Credits

Habitual is designed and built by **Mehul Sen** ([@not-mehul](https://github.com/not-mehul)).

- Icons: [Lucide](https://lucide.dev), ISC.
- Fonts and design: Fraunces (SIL Open Font License) through [dusk-dawn](https://github.com/not-mehul/dusk-dawn).

## Licence

[MIT](LICENSE) © 2026 Mehul Sen.
