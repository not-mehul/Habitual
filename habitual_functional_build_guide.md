# Habitual — Functional & Implementation Guide

## 1. Product Overview & Architectural Principles

**Habitual** is a 100% offline-first, single-player life-upkeep and chore gamification application built for solo adults. Designed to serve as a multi-year personal operating system, it transforms household chores, life administration, personal upkeep, and long-term maintenance into a deep RPG-style progression journey featuring customizable life skills, a 250+ level profile rank ladder, Skill Mastery prestige, Daily XP Streaks, periodic Boss Projects, equipable Titles, and an encyclopedia of over 130 tiered and hidden achievements.

### Core Design Pillars

1. **Strictly Offline & Isolated:** Zero internet access, zero user accounts, zero cloud sync, and zero external servers. All scheduling, randomization, progression math, notification queuing, and analytics execute locally on-device.
2. **Tech- & Aesthetic-Agnostic Specification:** This guide defines logical schemas, seed catalogs, deterministic algorithms, state machines, and functional behaviors independent of UI framework, storage engine, or visual styling.
3. **Ledger-Driven Truth:** Historical completions are stored as an append-only ledger of structured records. Profile stats, heatmaps, badge evaluations, and undo operations derive directly from or reconcile against this ledger to prevent state drift.
4. **Multi-Year Longevity:** Progression curves, 25 Profile Milestone Ranks, 10 Skill Mastery Tiers, Prestige Stars, and Mythic-tier accomplishments are engineered to reward both Day-1 momentum and Year-5 mastery.
5. **Soft, Reversible Stakes:** Neglecting skills introduces reversible friction (Skill Rust) rather than permanent loss of earned XP or levels.
6. **High Integrity, Low Exploitation:** Built-in guardrails (next-day Daily Goal changes, no retroactive logging, timer sanity caps, speed-bonus minimum thresholds, latched achievement rewards, and token storage caps) protect intrinsic motivation and statistical accuracy.

---

## 2. Conceptual Data Model

Implement local persistence using the following core entities (adaptable to relational SQL, document store, or embedded key-value databases):

### 2.1 `UserProfile` (Singleton)

| Field | Type | Description |
| ----- | ----- | ----- |
| `totalProfileXP` | Integer | Lifetime XP earned across all skills and bonuses. |
| `profileLevel` | Integer | Derived from `totalProfileXP` via the Profile Level Curve (uncapped beyond 250). |
| `currentMilestoneRank` | String/Enum | Highest unlocked Profile Milestone Rank (Ranks I–XXV + Paragon tiers). |
| `equippedTitleId` | String (Nullable) | Active custom Accomplishment Title / Epithet displayed on the profile header. |
| `unlockedTitleIds` | Array of Strings | All permanent Titles unlocked via Milestone Ranks or Achievements. |
| `activeDailyXPGoal` | Integer | XP required today to advance the Daily Streak. |
| `pendingDailyXPGoal` | Integer (Nullable) | New Daily XP Goal queued to take effect at `00:00` next local day. |
| `currentStreak` | Integer | Active consecutive qualifying days. |
| `longestStreak` | Integer | All-time highest streak achieved. |
| `totalGoalMetDays` | Integer | Lifetime count of days with `dayOutcome == GOAL_MET`. |
| `currentZeroRustStreak` | Integer | Consecutive non-vacation days ending with zero skills in `RUSTY` state. |
| `longestZeroRustStreak` | Integer | All-time longest Zero-Rust streak. |
| `currentBossWinStreak` | Integer | Consecutive Boss Projects defeated without an expiration. |
| `longestBossWinStreak` | Integer | All-time longest Boss victory streak. |
| `firstActivityDate` | Date (`YYYY-MM-DD`) | Local date of the user's very first completion (tracks app anniversaries). |
| `lastEvaluatedDate` | Date (`YYYY-MM-DD`) | Most recent local calendar date processed by the day-boundary reconciler. |
| `lastActiveTimestamp` | ISO Timestamp | Latest recorded user interaction (used for clock-tamper/timezone checks). |
| `tokens.streakFreezes` | Integer (`0..3`) | Current Streak Freeze inventory. |
| `tokens.vacationDays` | Integer (`0..15`) | Current Vacation Day inventory. |
| `tokens.rerollTokens` | Integer (`0..3`) | Current Boss Project Re-Roll Token inventory. |
| `weeklyBoosts.remaining` | Integer | Boost slots remaining for the current Monday–Sunday cycle. |
| `weeklyBoosts.lastResetWeek` | String (`YYYY-Www`) | ISO week identifier of the last Weekly Boost reset. |
| `vacation.isActive` | Boolean | Whether Vacation Mode is currently active. |
| `vacation.startDate` | Date (Nullable) | First local date covered by active Vacation Mode. |
| `vacation.endDate` | Date (Nullable) | Final local date (inclusive) covered by active Vacation Mode. |
| `settings.quietHoursStart` | Time (`HH:MM`) | Start of global notification suppression window. |
| `settings.quietHoursEnd` | Time (`HH:MM`) | End of global notification suppression window. |
| `settings.dailyNudgeTime` | Time (`HH:MM`) | Local time to fire the Daily XP Goal Nudge if unmet. |
| `settings.notificationToggles` | Object | Boolean flags for each of the 5 alert categories. |

### 2.2 `Skill`

| Field | Type | Description |
| ----- | ----- | ----- |
| `id` | UUID | Unique identifier. |
| `templateKey` | String (Nullable) | References starter catalog domain key (or `null` if custom-built). |
| `name` | String | Display name (e.g., *Kitchen & Culinary*, *Personal Finance*, or custom). |
| `isTemplate` | Boolean | Whether created from a starter template. |
| `isArchived` | Boolean | Archived skills are hidden from active task creation and exempt from Rust, while preserving historical XP and stats. |
| `totalSkillXP` | Integer | Cumulative XP earned in this skill. |
| `skillLevel` | Integer | Derived from `totalSkillXP` via the Skill Level Curve (uncapped beyond 100). |
| `skillMasteryTier` | String/Enum | Derived Mastery Title Tier (Tiers I–X + Mastery Stars beyond Level 100). |
| `prestigeStars` | Integer | Number of full 25-level Prestige milestones surpassed beyond Level 100. |
| `freshnessWindowDays` | Integer | Days without a completion before turning Rusty (default per template or `10`, configurable `3..30`). |
| `rustStatus` | Enum | `ACTIVE`, `AT_RISK`, or `RUSTY`. |
| `lastActivityDate` | Date (`YYYY-MM-DD`) | Local date of the last valid completion in this skill (or creation date). |
| `pausedRustDaysAccrued` | Integer | Number of days since `lastActivityDate` excluding Vacation Days. |

### 2.3 `Task`

| Field | Type | Description |
| ----- | ----- | ----- |
| `id` | UUID | Unique identifier. |
| `skillId` | UUID (FK) | Assigned `Skill`. |
| `title` | String | Task name. |
| `notes` | String (Optional) | Extra instructions or checklist context. |
| `effortTier` | Enum | `EASY`, `MEDIUM`, or `HARD`. |
| `timeXPConfig.enabled` | Boolean | Whether time-based XP is enabled for this task. |
| `timeXPConfig.mode` | Enum | `DURATION_ADDITIVE`, `DURATION_ONLY`, or `SPEED_BONUS`. |
| `timeXPConfig.estimatedMinutes` | Integer (Nullable) | Optional estimate used for Energy Filter and untimed `DURATION_*` completions. |
| `timeXPConfig.targetMinutes` | Integer (Nullable) | Par time (in minutes, minimum `2`) required when `mode == SPEED_BONUS`. |
| `timeXPConfig.consecutiveMaxSpeedRuns` | Integer | Tracks back-to-back completions hitting the maximum speed bonus cap (triggers an optional par-tightening suggestion at `3`). |
| `scheduleMode` | Enum | `FIXED`, `ROLLING`, `REPEATABLE_ANYTIME`, or `ONE_OFF`. |
| `scheduleRule` | Object (Nullable) | Recurrence definition (e.g., daily, weekdays, day-of-month, quarterly, or rolling interval $N$ days). |
| `nextDueDate` | Date (Nullable) | Next scheduled local date (`null` for `REPEATABLE_ANYTIME`). |
| `reminderTime` | Time (Nullable) | Optional task-specific local notification time on due date. |
| `isBoostedThisWeek` | Boolean | True if a Weekly XP Boost is currently applied to this task. |
| `subTasks` | Array of Objects | Ordered list of `{ id, title, isCompleted }`. |
| `isArchived` | Boolean | Soft-delete flag (also set when a `ONE_OFF` task completes). |
| `lastCompletedDate` | Date (Nullable) | Used by Boss Project selector to prioritize neglected Hard tasks. |

### 2.4 `ActiveTimer` (Persisted Session State)

| Field | Type | Description |
| ----- | ----- | ----- |
| `taskId` | UUID (FK) | Task currently being timed. |
| `state` | Enum | `RUNNING` or `PAUSED`. |
| `startedAtTimestamp` | ISO Timestamp | Timestamp when current running segment began (ensures accuracy across app restarts). |
| `accumulatedSeconds` | Integer | Total seconds accumulated from prior paused segments. |

### 2.5 `BossProjectState` (Singleton)

| Field | Type | Description |
| ----- | ----- | ----- |
| `status` | Enum | `IDLE`, `ACTIVE`, or `COOLDOWN`. |
| `activeTaskId` | UUID (Nullable) | The Hard task promoted to Boss Project. |
| `spawnedAtTimestamp` | ISO Timestamp | Exact start of the 168-hour active window. |
| `expiresAtTimestamp` | ISO Timestamp | `spawnedAtTimestamp + 168 hours`. |
| `cooldownUntilWeek` | String (`YYYY-Www`) | Earliest ISO week the next spawn roll is allowed. |
| `dryWeeksCount` | Integer | Consecutive eligible weeks without a spawn (drives anti-drought ramp). |
| `rejectedTaskIds` | Array of UUID | Tasks re-rolled during the current Boss cycle (excluded from redraw). |
| `lastRollWeek` | String (`YYYY-Www`) | Prevents rolling more than once per ISO week. |

### 2.6 `CompletionRecord` (Append-Only Ledger)

| Field | Type | Description |
| ----- | ----- | ----- |
| `id` | UUID | Unique transaction identifier. |
| `taskId` | UUID (FK) | Completed task. |
| `skillId` | UUID (FK) | Snapshot of task's skill at completion time. |
| `completedAtTimestamp` | ISO Timestamp | Exact local timestamp of completion. |
| `localDate` | Date (`YYYY-MM-DD`) | Strictly today's local date (no backdating). |
| `effortTierSnapshot` | Enum | `EASY`, `MEDIUM`, or `HARD`. |
| `scheduleModeSnapshot` | Enum | Snapshot of task's schedule mode. |
| `timeXPModeSnapshot` | Enum | `NONE`, `DURATION_ADDITIVE`, `DURATION_ONLY`, or `SPEED_BONUS`. |
| `durationSecondsLogged` | Integer | Exact seconds logged via timer or manual estimate (`0` if untimed). |
| `targetMinutesSnapshot` | Integer (Nullable) | Snapshot of `targetMinutes` if `timeXPModeSnapshot == SPEED_BONUS`. |
| `beatTargetTime` | Boolean | True if completed under `targetMinutes` while satisfying the Speed Bonus minimum timer guardrail. |
| `hitMaxSpeedCap` | Boolean | True if $r_{\text{speed}} = 1.0$. |
| `subTaskCountSnapshot` | Integer | Number of sub-tasks completed with this task. |
| `wasQuickPicked` | Boolean | True if selected via Quick Pick / Randomizer. |
| `baseXP` | Integer | XP from Effort Tier. |
| `timeXP` | Integer | XP from Duration-Based calculation OR Speed Bonus calculation. |
| `multiplierApplied` | Float | e.g., `1.0`, `1.75` (Boost), or `2.5` (Boss Project). |
| `totalXPAwarded` | Integer | Final integer XP credited to both Skill and Profile. |
| `wasBoosted` | Boolean | Whether a Weekly XP Boost was consumed. |
| `wasBossProject` | Boolean | Whether this completion defeated an active Boss Project. |
| `clearedSkillRust` | Boolean | Whether this completion flipped the skill from `RUSTY` to `ACTIVE`. |
| `previousDueDateSnapshot` | Date (Nullable) | Required for exact Undo restoration. |
| `previousSkillLastActivityDate` | Date (Nullable) | Required for exact Undo restoration. |
| `isUndone` | Boolean | Marks reversed transactions (excluded from stats). |

### 2.7 `DailySummary` (Materialized Daily Snapshot)

One record per local calendar date `YYYY-MM-DD`, created/finalized during day-boundary reconciliation:

* `date`: `YYYY-MM-DD`
* `xpEarned`: Integer
* `dailyGoalTarget`: Integer (locked target for that day)
* `tasksCompleted`: Integer
* `minutesLogged`: Integer
* `dayOutcome`: Enum (`GOAL_MET`, `STREAK_FROZEN`, `VACATION`, `MISSED`)
* `rustySkillCountAtEndOfDay`: Integer
* `distinctSkillsUsedCount`: Integer

### 2.8 `Achievement`

| Field | Type | Description |
| ----- | ----- | ----- |
| `id` | String | Stable unique key (e.g., `streak_365`, `boss_slayer_25`). |
| `category` | Enum | One of the 12 Achievement Categories (Section 10). |
| `tier` | Enum | `BRONZE`, `SILVER`, `GOLD`, `PLATINUM`, or `MYTHIC`. |
| `title` | String | Achievement display name. |
| `description` | String | Clear unlock condition (masked as *"Hidden Feat"* until unlocked if `isHidden == true`). |
| `isHidden` | Boolean | Secret accomplishments that surprise the user upon organic completion. |
| `currentProgress` | Integer | Live progress counter toward `targetProgress`. |
| `targetProgress` | Integer | Threshold required to unlock. |
| `isUnlocked` | Boolean | Completion state. |
| `unlockedAt` | ISO Timestamp (Nullable) | Timestamp of unlock. |
| `rewardType` | Enum | `NONE`, `REROLL_TOKEN`, `TITLE`, or `REROLL_AND_TITLE`. |
| `rewardTitleId` | String (Nullable) | Title unlocked when completed. |
| `rewardGranted` | Boolean | Permanently latched `true` once claimed (prevents Undo farming). |

---

## 3. Progression Engine (XP Math, 250+ Levels, Mastery Tiers & Titles)

### 3.1 XP Calculation Formulas

#### Effort Tier Base XP Defaults

* **Easy:** $B = 15$ XP (quick chores, under 10 minutes)
* **Medium:** $B = 35$ XP (standard chores, 10–30 minutes)
* **Hard:** $B = 70$ XP (heavy/dreaded chores, 30+ minutes; eligible for Boss Projects)

#### Time-Based XP Mode A: Duration-Based (`DURATION_ADDITIVE` & `DURATION_ONLY`)

Rewards sustained time invested on long or thorough chores:

* **Rate:** $R = 2$ XP per minute logged.
* **Session Sanity Cap:** $M_{\text{cap}} = 180$ minutes (3 hours) per single completion to prevent overnight forgotten timers from awarding infinite XP.
* **Effective Minutes:**

$$
M_{\text{eff}} = \min\left(\max\left(0, \text{round}\left(\frac{T_{\text{actual}}}{60}\right)\right), 180\right)
$$

where $T_{\text{actual}}$ is elapsed time in seconds.

* **Duration XP:**

$$
XP_{\text{duration}} = M_{\text{eff}} \times R
$$

#### Time-Based XP Mode B: Speed-Based / "Beat the Clock" (`SPEED_BONUS`)

Rewards efficiency and focus by awarding higher bonus XP the faster a task is completed relative to a user-defined par time (`targetMinutes`):

* **Active Timer Requirement:** To earn a Speed Bonus, the user **must** run the Built-In Timer for that completion. Completing a `SPEED_BONUS` task without running the timer awards standard Base Tier XP ($B$) with $XP_{\text{speed}} = 0$.
* **Par Time:** Let $T_{\text{target}} = \text{targetMinutes} \times 60$ (in seconds, minimum $120$ seconds / 2 minutes) and $T_{\text{actual}}$ be the timer's recorded elapsed seconds.
* **Maximum Speed Bonus Pool:** Capped at $50\%$ of the task's Base Tier XP so quick Easy tasks remain balanced against Hard chores:

$$
XP_{\text{speed\_max}} = \text{round}(0.50 \times B)
$$

*(Defaults: up to $+8$ XP on Easy, $+18$ XP on Medium, $+35$ XP on Hard — before Boost/Boss multipliers.)*

* **Speed Efficiency Ratio (Capped at 50% Time Saved):**
  Finishing faster linearly scales the bonus up to $100\%$ of $XP_{\text{speed\_max}}$ once the user beats par time by $50\%$ (i.e., finishes in half the target time or less). Capping at $50\%$ time saved encourages brisk focus without incentivizing rushed, sloppy work:

$$
r_{\text{speed}} = \begin{cases} 0 & \text{if } T_{\text{actual}} \ge T_{\text{target}} \\ \min\left(1.0, \dfrac{T_{\text{target}} - T_{\text{actual}}}{0.50 \times T_{\text{target}}}\right) & \text{if } T_{\text{actual}} < T_{\text{target}} \end{cases}
$$

* **Minimum Timer Guardrail (Accidental Instant-Complete Protection):**

$$
T_{\text{min}} = \max\left(15, \text{round}(0.10 \times T_{\text{target}})\right) \text{ seconds}
$$

If $T_{\text{actual}} < T_{\text{min}}$, set $XP_{\text{speed}} = 0$ and `beatTargetTime = false`, displaying a non-punitive notice (*"Finished too fast for a Speed Bonus — consider lowering this task's Target Time"*).

* **Speed Bonus XP Formula:**

$$
XP_{\text{speed}} = \begin{cases} \text{round}\left(XP_{\text{speed\_max}} \times r_{\text{speed}}\right) & \text{if } T_{\text{min}} \le T_{\text{actual}} < T_{\text{target}} \\ 0 & \text{otherwise} \end{cases}
$$

* **Zero-Penalty Overtime Rule:** If $T_{\text{actual}} \ge T_{\text{target}}$, the user earns $XP_{\text{speed}} = 0$ and still receives $100\%$ of Base Tier XP ($B$).
* **Par Calibration Hint:** If `consecutiveMaxSpeedRuns` reaches `3`, display an optional suggestion to tighten `targetMinutes` (e.g., to their recent average time) so the challenge stays engaging.

#### Subtotal Before Multipliers

* If `timeXPConfig.enabled == false`: $XP_{\text{sub}} = B$
* If `mode == DURATION_ADDITIVE`: $XP_{\text{sub}} = B + XP_{\text{duration}}$
* If `mode == DURATION_ONLY`: $XP_{\text{sub}} = \max(5, XP_{\text{duration}})$
* If `mode == SPEED_BONUS`: $XP_{\text{sub}} = B + XP_{\text{speed}}$

#### Multipliers & Stacking Rules

* **Standard Completion:** $k = 1.0$
* **Weekly XP Boost Active:** $k = 1.75$ (requires skill `rustStatus != RUSTY`)
* **Boss Project Defeat:** $k = 2.5$
* **Mutually Exclusive Rule:** Weekly XP Boosts **cannot** be applied to an active Boss Project task (if an already-boosted task is promoted to a Boss Project, its Boost slot is automatically refunded to `weeklyBoosts.remaining`).

#### Final XP Formula

$$
XP_{\text{final}} = \text{round}\left(XP_{\text{sub}} \times k\right)
$$

Both `Skill.totalSkillXP` and `UserProfile.totalProfileXP` increment by $XP_{\text{final}}$.

---

### 3.2 Multi-Year Profile Level Curve & 25 Milestone Ranks (Levels 1–250+)

To support genuine multi-year life transformation—fast, rewarding early momentum in Week 1, meaningful monthly promotions in Year 1, and aspirational endgame ranks across Years 2–7+—the Profile Level Curve uses a smooth polynomial ramp.

XP required to advance from Profile Level $P$ to $P + 1$:

$$
\Delta XP_{\text{profile}}(P) = \text{round}\left(120 + 22 \times P^{1.2}\right)
$$

* **Pacing Benchmarks (assuming an active solo adult earning $\approx 250$ XP/day):**
  * Level $1 \rightarrow 2$: $142$ XP (Day 1)
  * Level $10$: $\approx 3{,}000$ cumulative XP ($\approx 2$ weeks)
  * Level $25$: $\approx 15{,}000$ cumulative XP ($\approx 2$ months)
  * Level $50$: $\approx 60{,}000$ cumulative XP ($\approx 8$ months)
  * Level $100$: $\approx 258{,}000$ cumulative XP ($\approx 2.5\text{–}3$ years)
  * Level $150$: $\approx 624{,}000$ cumulative XP ($\approx 5\text{–}6$ years)
  * Level $250$: $\approx 1{,}900{,}000$ cumulative XP (multi-year lifetime legend)

#### The 25 Profile Milestone Ranks (Organized into 5 Eras)

Every Milestone Rank permanently unlocks its Rank Title (equipable anytime) and milestone rewards. Weekly XP Boost capacity scales cleanly from **2/week** up to **7/week** (one boost for every day of the week at endgame mastery):

| Era | Rank | Profile Level | Rank Title | Weekly Boosts | Special Milestone Perk |
| ----- | ----- | ----- | ----- | ----- | ----- |
| **Era I: Foundations** | Rank I | Level 1 | *Fresh Slate* | 2 / week | Starting Rank |
| | Rank II | Level 3 | *Spark Igniter* | 2 / week | Unlocks Rank Title |
| | Rank III | Level 6 | *Steady Hand* | 2 / week | Unlocks Rank Title |
| | Rank IV | Level 10 | *Routine Builder* | **3 / week** | $+1$ Weekly Boost + $+1$ Re-Roll Token |
| | Rank V | Level 15 | *Habit Apprentice* | 3 / week | Unlocks Rank Title |
| **Era II: Momentum** | Rank VI | Level 20 | *Order Keeper* | 3 / week | $+1$ Re-Roll Token |
| | Rank VII | Level 25 | *Daily Architect* | **4 / week** | $+1$ Weekly Boost |
| | Rank VIII | Level 32 | *Household Steward* | 4 / week | Unlocks Rank Title |
| | Rank IX | Level 40 | *Rhythm Keeper* | 4 / week | $+1$ Re-Roll Token |
| | Rank X | Level 50 | *Domain Warden* | **5 / week** | $+1$ Weekly Boost + $+1$ Re-Roll Token |
| **Era III: Stewardship** | Rank XI | Level 60 | *Sanctuary Builder* | 5 / week | Unlocks Rank Title |
| | Rank XII | Level 70 | *Master of Upkeep* | 5 / week | $+1$ Re-Roll Token |
| | Rank XIII | Level 85 | *System Sovereign* | **6 / week** | $+1$ Weekly Boost |
| | Rank XIV | Level 100 | *Centurion of Order* | 6 / week | $+1$ Re-Roll Token + Era Title |
| | Rank XV | Level 115 | *Grand Custodian* | 6 / week | Unlocks Rank Title |
| **Era IV: Mastery** | Rank XVI | Level 130 | *Life Engineer* | 6 / week | $+1$ Re-Roll Token |
| | Rank XVII | Level 150 | *Paragon of Discipline* | **7 / week** | Max Daily Boost Allowance (7/week) |
| | Rank XVIII | Level 165 | *Chronicle Keeper* | 7 / week | Unlocks Rank Title |
| | Rank XIX | Level 180 | *Prime Sentinel* | 7 / week | $+1$ Re-Roll Token |
| | Rank XX | Level 200 | *Apex Habitual* | 7 / week | $+1$ Re-Roll Token + Era Title |
| **Era V: Legacy** | Rank XXI | Level 210 | *Living Blueprint* | 7 / week | Unlocks Rank Title |
| | Rank XXII | Level 220 | *Timeless Steward* | 7 / week | Unlocks Rank Title |
| | Rank XXIII | Level 230 | *Sovereign of Self* | 7 / week | $+1$ Re-Roll Token |
| | Rank XXIV | Level 240 | *Ascendant Architect* | 7 / week | Unlocks Rank Title |
| | Rank XXV | Level 250 | *Eternal Habitual* | 7 / week | $+1$ Re-Roll Token + Final Era Title |

#### Uncapped Paragon Ascension (Levels 251+)

Levels never stop increasing after Level 250. For every $25$ levels surpassed beyond Level 250 (Levels 275, 300, 325, ...), the user earns an uncapped **Paragon Tier** numeral (*Eternal Habitual I, II, III, ...*) and $+1$ Re-Roll Token (or $+200$ overflow Profile XP).

---

### 3.3 Skill Level Curve, 10 Mastery Tiers & Prestige Stars (Levels 1–100+)

Each individual Skill follows its own progression curve so focused effort in one area of life visibly pays off.

XP required to advance from Skill Level $L$ to $L + 1$:

$$
\Delta XP_{\text{skill}}(L) = \text{round}\left(60 + 18 \times L^{1.25}\right)
$$

* **Pacing Benchmarks (assuming $\approx 40$ XP/day in an active skill):**
  * Level $1 \rightarrow 2$: $78$ XP
  * Level $10$: $\approx 2{,}200$ cumulative XP ($\approx 2$ months)
  * Level $25$: $\approx 12{,}500$ cumulative XP ($\approx 9\text{–}10$ months)
  * Level $50$: $\approx 55{,}000$ cumulative XP ($\approx 3$ years)
  * Level $100$: $\approx 250{,}000$ cumulative XP (lifetime mastery of a domain)

#### 10-Tier Skill Mastery Ladder

Every Skill automatically displays its earned Mastery Rank (e.g., *Artisan of Kitchen & Culinary* or *Grandmaster of Personal Finance*):

| Mastery Tier | Skill Level | Mastery Prefix / Suffix | Milestone Recognition |
| ----- | ----- | ----- | ----- |
| Tier I | Level 1 | *Initiate* | Skill activated |
| Tier II | Level 5 | *Apprentice* | Early consistency established |
| Tier III | Level 10 | *Practitioner* | Reliable foundational habits |
| Tier IV | Level 15 | *Adept* | Noticeable domain fluency |
| Tier V | Level 25 | *Specialist* | Unlocks custom Skill Title eligibility |
| Tier VI | Level 40 | *Artisan* | High-consistency craft |
| Tier VII | Level 55 | *Expert* | Long-term reliability |
| Tier VIII | Level 70 | *Master* | Veteran domain authority |
| Tier IX | Level 85 | *Grandmaster* | Elite multi-year dedication |
| Tier X | Level 100 | *Virtuoso* | Pinnacle mastery + Prestige unlock |

#### Skill Prestige Stars (Levels 101+)

Beyond Skill Level 100, skills continue leveling indefinitely and gain **1 Prestige Star** at Level 100 and an additional Prestige Star every $+25$ levels thereafter (Level 125, 150, 175, ...), displayed directly alongside the skill badge.

---

### 3.4 Equipable Profile Titles (Epithets)

In addition to automatic Milestone Ranks, users can equip any unlocked **Accomplishment Title** (earned from achievements in Section 10) on their Profile Header. Examples include:

* **Streak Titles:** *the Consistent*, *the Unbroken*, *Keeper of the Flame*, *the Relentless*, *Force of Nature*, *Immortal Rhythm*
* **Speed & Timer Titles:** *Clockwork*, *Time Bender*, *Velocity Master*, *Chronomancer*, *Deep Focus*
* **Boss Slayer Titles:** *Giant Killer*, *Boss Hunter*, *Dread Bane*, *Titan Breaker*, *Unstoppable Force*
* **Rust & Resilience Titles:** *Rustbane*, *the Polished*, *Phoenix of Order*, *Stainless*
* **Lifestyle & Rhythm Titles:** *Dawnbreaker*, *Night Watch*, *Weekend Titan*, *Low-Energy Legend*, *Polymath*, *Architect of Calm*, *Zero-Friction*

---

## 4. Comprehensive Life-Upkeep Starter Catalog

To make **Habitual** immediately life-changing on Day 1 without forcing users to invent everything from scratch, ship a built-in **14-Domain Starter Catalog** containing **126 pre-configured chores and life-upkeep routines**. During onboarding (or anytime via *"Add from Catalog"*), users can enable entire Skill templates, cherry-pick individual starter tasks, edit any field, or create custom Skills/Tasks from scratch.

### Legend for Catalog Tables

* **Tier:** `E` = Easy ($15$ XP), `M` = Medium ($35$ XP), `H` = Hard ($70$ XP, Boss-eligible)
* **Mode:** `FIX` = Fixed Schedule, `ROL` = Rolling Interval, `ANY` = Repeatable Anytime, `ONE` = One-Off Task
* **Time XP:** `NONE` = Standard Tier XP, `DUR+` = Duration Additive, `DUR` = Duration Only, `SPD(Xm)` = Speed Bonus with $X$-minute target par

---

### Domain 1: Kitchen & Culinary (`Freshness: 5 days`)

| Starter Task | Tier | Mode | Default Recurrence | Time XP Mode |
| ----- | ----- | ----- | ----- | ----- |
| Wipe down counters & stovetop | E | ANY | Anytime | `SPD(6m)` |
| Load or unload dishwasher | E | ANY | Anytime | `SPD(8m)` |
| Hand-wash pots, pans & knives | E | ANY | Anytime | `SPD(10m)` |
| Take out kitchen trash & compost | E | FIX | Every 2–3 days | `NONE` |
| Clear sink & sanitize faucet/drain | E | FIX | Daily (evening) | `SPD(5m)` |
| Wipe microwave & small appliances | E | ROL | Every 7 days | `SPD(8m)` |
| Toss expired food & wipe fridge shelves | M | ROL | Every 14 days | `DUR+` |
| Sweep & spot-mop kitchen floor | M | FIX | Weekly (Sun) | `SPD(15m)` |
| Organize pantry & check staples | M | ROL | Every 30 days | `DUR+` |
| Deep-clean oven & range hood | H | ROL | Every 90 days | `DUR+` |
| Deep-clean & defrost freezer/fridge coils | H | ROL | Every 120 days | `DUR+` |
| Descale kettle, coffee maker & dishwasher | M | ROL | Every 45 days | `NONE` |

### Domain 2: Laundry & Wardrobe (`Freshness: 10 days`)

| Starter Task | Tier | Mode | Default Recurrence | Time XP Mode |
| ----- | ----- | ----- | ----- | ----- |
| Put away clean clothes (no chair pile!) | E | ANY | Anytime | `SPD(10m)` |
| Wash & dry a regular laundry load | M | ROL | Every 5 days | `NONE` |
| Fold & sort a full basket of laundry | M | ANY | Anytime | `SPD(15m)` |
| Wash & change bedsheets and pillowcases | M | ROL | Every 10 days | `NONE` |
| Wash bath towels & kitchen linens | E | ROL | Every 7 days | `NONE` |
| Iron or steam wrinkled garments | M | ANY | Anytime | `DUR+` |
| Clean washing machine drum & lint trap | M | ROL | Every 30 days | `NONE` |
| Spot-treat stains & hand-wash delicates | M | ROL | Every 14 days | `DUR+` |
| Seasonal wardrobe rotation & declutter | H | ROL | Every 90 days | `DUR+` |
| Polish/clean shoes & repair loose buttons | H | ROL | Every 60 days | `DUR+` |

### Domain 3: Living Space & Cleaning (`Freshness: 7 days`)

| Starter Task | Tier | Mode | Default Recurrence | Time XP Mode |
| ----- | ----- | ----- | ----- | ----- |
| 5-minute living room surface reset | E | FIX | Daily | `SPD(5m)` |
| Make bed & clear nightstand | E | FIX | Daily | `SPD(3m)` |
| Empty all bathroom & desk wastebaskets | E | FIX | Weekly | `SPD(5m)` |
| Vacuum main floors & rugs | M | FIX | Weekly | `SPD(20m)` |
| Mop hard floors throughout home | M | ROL | Every 10 days | `DUR+` |
| Clean toilet, sink & bathroom mirror | M | FIX | Weekly | `SPD(15m)` |
| Scrub shower, tub & grout | H | ROL | Every 14 days | `DUR+` |
| Dust shelves, baseboards & ceiling fans | M | ROL | Every 14 days | `DUR+` |
| Clean interior windows & glass doors | H | ROL | Every 45 days | `DUR+` |
| Sanitize doorknobs, light switches & remotes | E | ROL | Every 14 days | `SPD(8m)` |
| Deep-clean under sofa, bed & heavy furniture | H | ROL | Every 60 days | `DUR+` |

### Domain 4: Home & Property Maintenance (`Freshness: 21 days`)

| Starter Task | Tier | Mode | Default Recurrence | Time XP Mode |
| ----- | ----- | ----- | ----- | ----- |
| Check & replace burnt-out lightbulbs | E | ROL | Every 30 days | `NONE` |
| Replace HVAC / air purifier filters | M | ROL | Every 90 days | `NONE` |
| Test smoke & carbon monoxide detectors | E | ROL | Every 30 days | `NONE` |
| Flush drains & check under sinks for leaks | M | ROL | Every 60 days | `NONE` |
| Tighten loose cabinet hinges, handles & screws | M | ROL | Every 60 days | `DUR+` |
| Clean dryer exhaust vent & vacuum filters | H | ROL | Every 90 days | `DUR+` |
| Inspect caulking, weatherstripping & seals | H | ROL | Every 120 days | `DUR+` |
| Touch up wall scuffs, paint chips & trim | H | ROL | Every 180 days | `DUR+` |
| Flush water heater / inspect breaker panel | H | ROL | Every 180 days | `DUR+` |

### Domain 5: Personal Finance & Paperwork (`Freshness: 14 days`)

| Starter Task | Tier | Mode | Default Recurrence | Time XP Mode |
| ----- | ----- | ----- | ----- | ----- |
| Log daily/recent expenses & check balances | E | FIX | Twice weekly | `SPD(8m)` |
| Sort physical mail & shred junk | E | FIX | Weekly | `SPD(8m)` |
| Pay rent, mortgage, or utility bills | M | FIX | Monthly (1st) | `NONE` |
| Reconcile credit card statements for errors | M | FIX | Monthly (15th) | `DUR+` |
| Audit recurring subscriptions & cancel waste | M | ROL | Every 60 days | `DUR+` |
| Review monthly budget & savings transfer | M | FIX | Monthly (End) | `DUR+` |
| File receipts, warranties & medical docs | M | ROL | Every 30 days | `DUR+` |
| Review credit report, insurance & beneficiaries | H | ROL | Every 180 days | `DUR+` |
| Prepare & organize annual tax documents | H | FIX | Yearly (Feb) | `DUR+` |

### Domain 6: Digital Hygiene & Tech (`Freshness: 14 days`)

| Starter Task | Tier | Mode | Default Recurrence | Time XP Mode |
| ----- | ----- | ----- | ----- | ----- |
| Clear email inbox to actionable zero | E | FIX | Twice weekly | `SPD(12m)` |
| Clear desktop, Downloads folder & screenshots | E | FIX | Weekly | `SPD(8m)` |
| Clean keyboard, mouse & monitor/phone screens | E | ROL | Every 14 days | `SPD(6m)` |
| Unsubscribe from 5+ noisy newsletters | E | ROL | Every 14 days | `SPD(10m)` |
| Run OS, browser & critical app updates | E | ROL | Every 14 days | `NONE` |
| Export local Habitual backup & verify drive backups | M | FIX | Monthly | `NONE` |
| Cull duplicate phone photos & clear storage | M | ROL | Every 30 days | `DUR+` |
| Audit password manager & rotate weak logins | H | ROL | Every 90 days | `DUR+` |
| Deep-organize cloud/local folders & archive old projects | H | ROL | Every 90 days | `DUR+` |

### Domain 7: Meal Prep & Nutrition Upkeep (`Freshness: 7 days`)

| Starter Task | Tier | Mode | Default Recurrence | Time XP Mode |
| ----- | ----- | ----- | ----- | ----- |
| Draft weekly grocery list from meal plan | E | FIX | Weekly (Sat) | `SPD(10m)` |
| Complete grocery shopping run | M | FIX | Weekly (Sun) | `DUR+` |
| Wash, chop & store fresh produce | M | FIX | Weekly | `SPD(20m)` |
| Cook a homemade balanced meal | M | ANY | Anytime | `DUR+` |
| Pack next-day lunch & snacks | E | FIX | Weekdays | `SPD(10m)` |
| Refill water filter pitcher / wash water bottle | E | FIX | Daily | `NONE` |
| Batch-cook lunches or dinners for 3+ days | H | FIX | Weekly (Sun) | `DUR+` |
| Restock spice rack, oils & dry bulk grains | M | ROL | Every 30 days | `NONE` |

### Domain 8: Body, Grooming & Physical Upkeep (`Freshness: 5 days`)

| Starter Task | Tier | Mode | Default Recurrence | Time XP Mode |
| ----- | ----- | ----- | ----- | ----- |
| Complete morning/evening skincare & dental floss | E | FIX | Daily | `NONE` |
| Take daily vitamins / refill weekly pill organizer | E | FIX | Weekly | `NONE` |
| 10-minute mobility, stretching, or walk | E | ANY | Anytime | `DUR+` |
| Full workout / strength / cardio session | M | ANY | Anytime | `DUR+` |
| Nail care, beard/hair trim & personal grooming | E | ROL | Every 7 days | `SPD(12m)` |
| Replace toothbrush head & sanitize grooming tools | E | ROL | Every 60 days | `NONE` |
| Schedule or attend medical, dental, or vision checkup | H | ROL | Every 180 days | `NONE` |
| Audit medicine cabinet & dispose of expired meds | M | ROL | Every 90 days | `DUR+` |

### Domain 9: Mind, Focus & Daily Reset (`Freshness: 5 days`)

| Starter Task | Tier | Mode | Default Recurrence | Time XP Mode |
| ----- | ----- | ----- | ----- | ----- |
| Evening shutdown: clear desk & prep tomorrow's top 3 | E | FIX | Daily | `SPD(8m)` |
| 10-minute screen-free reflection, journal, or breathwork | E | ANY | Anytime | `DUR` |
| Weekly review: update calendar & prune overdue tasks | M | FIX | Weekly (Sun) | `DUR+` |
| Read 20+ minutes of a book or study material | M | ANY | Anytime | `DUR+` |
| Clean & reset workspace / cable tidy | M | ROL | Every 14 days | `SPD(15m)` |
| Monthly life check-in: review goals, habits & energy | H | FIX | Monthly (End) | `DUR+` |
| Deep-focus 60-minute personal skill or project sprint | H | ANY | Anytime | `DUR+` |

### Domain 10: Auto, Transit & Errands (`Freshness: 14 days`)

| Starter Task | Tier | Mode | Default Recurrence | Time XP Mode |
| ----- | ----- | ----- | ----- | ----- |
| Clear trash & clutter out of car interior | E | FIX | Weekly | `SPD(6m)` |
| Refuel tank / top up EV charge before low | E | ANY | Anytime | `NONE` |
| Check tire pressure, wiper blades & washer fluid | E | ROL | Every 30 days | `SPD(10m)` |
| Exterior car wash & windshield clean | M | ROL | Every 21 days | `DUR+` |
| Vacuum car mats & wipe interior dash/console | M | ROL | Every 30 days | `DUR+` |
| Drop off returns, packages, donations, or recycling | M | ANY | Anytime | `NONE` |
| Schedule or perform oil change & tire rotation | H | ROL | Every 120 days | `NONE` |
| Full interior/exterior car detail & trunk organizer reset | H | ROL | Every 90 days | `DUR+` |
| Renew registration, inspection, or transit pass | M | ROL | Every 180 days | `NONE` |

### Domain 11: Yard, Garden & Pets (`Freshness: 7 days`)

| Starter Task | Tier | Mode | Default Recurrence | Time XP Mode |
| ----- | ----- | ----- | ----- | ----- |
| Water houseplants / check soil moisture | E | FIX | Every 3–4 days | `SPD(8m)` |
| Clean pet bowls, litter box, or habitat | E | FIX | Daily | `SPD(6m)` |
| Walk, brush, or play-enrich pet | M | FIX | Daily | `DUR+` |
| Mow lawn, edge walkways, or sweep patio/balcony | M | ROL | Every 10 days | `DUR+` |
| Pull weeds & deadhead garden beds | M | ROL | Every 14 days | `DUR+` |
| Bathe pet & trim nails / give monthly preventatives | H | ROL | Every 30 days | `DUR+` |
| Repot overgrown plants & fertilize soil | M | ROL | Every 60 days | `DUR+` |
| Heavy yard cleanup, gutter clear, or seasonal pruning | H | ROL | Every 90 days | `DUR+` |

### Domain 12: Social, Correspondence & Relationships (`Freshness: 14 days`)

| Starter Task | Tier | Mode | Default Recurrence | Time XP Mode |
| ----- | ----- | ----- | ----- | ----- |
| Reply to overdue texts, messages, or personal emails | E | FIX | Twice weekly | `SPD(10m)` |
| Call or voice-note a family member or close friend | E | FIX | Weekly | `NONE` |
| Check upcoming birthdays & anniversaries for next 30 days | E | FIX | Monthly (1st) | `SPD(5m)` |
| Plan a hangout, dinner, or coffee catch-up | M | ROL | Every 14 days | `NONE` |
| Buy/wrap a gift or write a handwritten thank-you card | M | ANY | Anytime | `DUR+` |
| Host friends or family (prep space & hospitality) | H | ANY | Anytime | `DUR+` |
| Reconnect with an old mentor or distant friend | M | ROL | Every 30 days | `NONE` |

### Domain 13: Storage, Gear & Decluttering (`Freshness: 21 days`)

| Starter Task | Tier | Mode | Default Recurrence | Time XP Mode |
| ----- | ----- | ----- | ----- | ----- |
| 10-item quick declutter (trash, recycle, or donate) | E | ROL | Every 14 days | `SPD(10m)` |
| Reset entryway: shoes, keys, coats & bags | E | FIX | Weekly | `SPD(6m)` |
| Organize one junk drawer or cabinet shelf | M | ROL | Every 14 days | `SPD(20m)` |
| Clean & maintain hobby, sports, or camping gear | M | ROL | Every 45 days | `DUR+` |
| Sort donation box & load into car/drop-off | M | ROL | Every 30 days | `NONE` |
| Deep-declutter & reorganize closet | H | ROL | Every 120 days | `DUR+` |
| Deep-clean & reorganize garage, attic, or storage unit | H | ROL | Every 180 days | `DUR+` |

### Domain 14: Seasonal & Emergency Readiness (`Freshness: 30 days`)

| Starter Task | Tier | Mode | Default Recurrence | Time XP Mode |
| ----- | ----- | ----- | ----- | ----- |
| Check flashlight batteries, power banks & first-aid kit | E | ROL | Every 60 days | `SPD(10m)` |
| Verify fire extinguisher pressure & emergency exits | E | ROL | Every 90 days | `NONE` |
| Rotate stored emergency water & shelf-stable supplies | M | ROL | Every 180 days | `DUR+` |
| Update emergency contact sheet & vital document folder | M | ROL | Every 180 days | `DUR+` |
| Prepare home for extreme weather (winterize / summer prep) | H | ROL | Every 180 days | `DUR+` |
| Deep-clean seasonal gear (fans, space heaters, AC units) | H | ROL | Every 180 days | `DUR+` |

---

## 5. Token & Boost Economy

### 5.1 Inventory Caps & Rules

| Resource | Hard Cap | Rollover? | Earning Triggers | Consumption Trigger |
| ----- | ----- | ----- | ----- | ----- |
| **Streak Freeze** | $3$ | Yes | $+1$ at first 3-day streak (onboarding); $+1$ every $7$ consecutive streak days ($7, 14, 21, \dots$) | Auto-consumed during day-boundary reconciliation if Daily XP Goal was missed and Vacation Mode is inactive. |
| **Vacation Day** | $15$ | Yes | $+1$ every $14$ consecutive streak days ($14, 28, 42, \dots$) AND $+2$ every $30$ consecutive streak days ($30, 60, 90, \dots$) | Manually scheduled by user for $N$ consecutive calendar days ($1 \le N \le \text{inventory}$). |
| **Re-Roll Token** | $3$ | Yes | Milestone Rank unlocks (Section 3.2) and designated Achievement prizes (Section 10). | Manually spent during an active Boss Project to redraw a different eligible Hard task. |
| **Weekly XP Boost** | Scales ($2 \dots 7$) | **No** | Automatically refilled to current Milestone Rank allowance every Monday at `00:00` local time. | Spent when applied to a non-Boss, non-Rusty task and that task is completed. |

### 5.2 Cap Overflow Compensation

Whenever a Streak Freeze, Vacation Day, or Re-Roll Token is earned while the user is already at its hard cap, the overflow converts directly into bonus Profile XP (added to `UserProfile.totalProfileXP` only, not to a specific skill) so rewards never feel wasted:

* Overflow **Streak Freeze**: $+100$ Profile XP
* Overflow **Vacation Day**: $+150$ Profile XP
* Overflow **Re-Roll Token**: $+200$ Profile XP

### 5.3 Weekly Boost Lifecycle Details

* **Applying/Removing:** Users can toggle a Boost on any eligible task prior to completion. Removing a Boost from an *uncompleted* task immediately refunds the slot (within the same week).
* **Week Rollover:** At Monday `00:00`, any Boost flag left on an uncompleted task from the prior week is cleared, and `weeklyBoosts.remaining` resets to the user's current Rank allowance.
* **Rust Restriction:** If a boosted task's parent skill turns `RUSTY` before the task is completed, the Boost flag is automatically stripped and refunded (if still in the same week) until the user clears the Rust with a standard completion.

---

## 6. Day-Boundary Reconciliation, Streaks, Vacation Mode & Skill Rust

Because **Habitual** has no background server, the app runs a deterministic **Reconciliation Engine** on every app launch, foreground resume, and midnight tick while open.

### 6.1 Chronological Multi-Day Reconciliation Algorithm

If the user has not opened the app for multiple days (e.g., `lastEvaluatedDate = 2026-11-24`, `today = 2026-11-28`), iterate strictly day-by-day for each completed past date $D \in [\text{lastEvaluatedDate} + 1, \text{today} - 1]$:

1. **Apply Pending Daily Goal:** If `pendingDailyXPGoal != null`, set `activeDailyXPGoal = pendingDailyXPGoal` and clear `pendingDailyXPGoal = null` at the start of date $D$.
2. **Evaluate Daily Streak Outcome for Date $D$:**
   * Let $XP_D$ be the sum of `totalXPAwarded` from non-undone `CompletionRecord` rows where `localDate == D`.
   * **Case A — Vacation Active on Date $D$:**
     * `dayOutcome = VACATION`.
     * Streak remains unchanged (does not increment, does not reset).
     * No Streak Freeze consumed; Skill Rust and Zero-Rust streak counters pause cleanly.
   * **Case B — Goal Met ($XP_D \ge \text{activeDailyXPGoal}$):**
     * `dayOutcome = GOAL_MET`.
     * `currentStreak += 1`; `totalGoalMetDays += 1`; update `longestStreak = max(longestStreak, currentStreak)`.
     * Check streak reward milestones (`currentStreak == 3` first time ever, `currentStreak % 7 == 0`, `currentStreak % 14 == 0`, `currentStreak % 30 == 0`) and grant tokens or overflow XP.
   * **Case C — Goal Missed & `tokens.streakFreezes > 0`:**
     * `dayOutcome = STREAK_FROZEN`.
     * `tokens.streakFreezes -= 1`.
     * Streak remains preserved at current count (does not increment).
   * **Case D — Goal Missed & `tokens.streakFreezes == 0`:**
     * `dayOutcome = MISSED`.
     * `currentStreak = 0`.
3. **Evaluate Skill Rust for Date $D$:**
   * Skip if `dayOutcome == VACATION`.
   * For every active (non-archived) `Skill`:
     * If at least one non-undone completion occurred in this skill on date $D$: set `pausedRustDaysAccrued = 0`, `rustStatus = ACTIVE`.
     * Else: increment `pausedRustDaysAccrued += 1`.
     * Calculate remaining freshness days: $R_{\text{rem}} = \text{freshnessWindowDays} - \text{pausedRustDaysAccrued}$.
     * If $R_{\text{rem}} \le 0$: set `rustStatus = RUSTY` (strip any active Weekly Boosts on tasks in this skill).
     * Else if $R_{\text{rem}} \le 2$: set `rustStatus = AT_RISK`.
     * Else: set `rustStatus = ACTIVE`.
   * Count active skills with `rustStatus == RUSTY` at end of day $D$. If count is $0$ (and user has $\ge 1$ active skill), increment `currentZeroRustStreak += 1` and update `longestZeroRustStreak`; else reset `currentZeroRustStreak = 0`.
4. **Write `DailySummary` for Date $D$.**
5. **Advance `lastEvaluatedDate = D`.**

After finishing past dates, run **Current-Day Checks for `today`**:

* If `pendingDailyXPGoal != null` and `lastEvaluatedDate < today`, apply `pendingDailyXPGoal` now.
* Check ISO week rollover (`currentISOWeek != weeklyBoosts.lastResetWeek`): clear leftover task boost flags and reset `weeklyBoosts.remaining`.
* Check Boss Project expiration and weekly spawn roll (Section 7).
* Evaluate Achievements and reschedule all local notifications (Section 9).

### 6.2 Daily Goal Guardrail

* When the user edits their Daily XP Goal during the day, the app saves the value to `pendingDailyXPGoal` and displays a banner: *"New Daily Goal of X XP takes effect tomorrow at 12:00 AM."*
* **Exception:** During initial first-run onboarding (before the first task is logged), setting the Daily Goal updates `activeDailyXPGoal` immediately.

### 6.3 Vacation Mode Mechanics

* **Activation:** User selects a start date (`today` or a future date) and duration $N$ ($1 \le N \le \text{tokens.vacationDays}$). Immediately deducts $N$ from `tokens.vacationDays`.
* **Same-Day Activation:** Allowed as long as it is activated before `23:59` local time on `today`.
* **Early Cancellation:** If the user ends Vacation Mode early, refund any **unused full future calendar days** back to `tokens.vacationDays` (respecting the cap of $15$).
* **Completing Chores on Vacation:** Users may still log chores during Vacation Mode to earn Skill XP, Profile XP, and keep skills polished without breaking Vacation protection.

### 6.4 Skill Rust Soft Stakes & Recovery

* **While `RUSTY`:**
  * Earned Skill XP and Skill Level remain **100% intact**.
  * The skill is visually flagged as `RUSTY` across lists and profile views.
  * Tasks belonging to a `RUSTY` skill **cannot** be assigned a Weekly XP Boost.
* **Recovery:** Completing any task in a `RUSTY` skill immediately resets `pausedRustDaysAccrued = 0`, sets `rustStatus = ACTIVE`, sets `CompletionRecord.clearedSkillRust = true`, and increments lifetime **Rust Recoveries**.

---

## 7. Offline Boss Project Engine

Boss Projects create periodic, high-stakes weekly challenges averaging roughly once per month without requiring any server events.

### 7.1 Weekly Spawn Probability & Cooldown Rules

Evaluated whenever a new ISO week begins (Monday `00:00` local time) and `currentISOWeek != BossProjectState.lastRollWeek`:

1. **Pre-checks:**
   * Update `lastRollWeek = currentISOWeek`.
   * If `status == ACTIVE`: skip roll.
   * If `status == COOLDOWN` and `currentISOWeek < cooldownUntilWeek`: skip roll.
   * If `vacation.isActive == true`: defer roll until Vacation Mode ends.
   * If `cooldownUntilWeek` has passed, transition `status = IDLE`.
2. **Anti-Drought Probability Curve:**
   Let $W_{\text{dry}}$ be `dryWeeksCount` (starting at $0$ on the first eligible week):

$$
P_{\text{spawn}}(W_{\text{dry}}) = \begin{cases} 0.25 & \text{if } W_{\text{dry}} \in \{0, 1, 2\} \\ 0.45 & \text{if } W_{\text{dry}} = 3 \\ 0.70 & \text{if } W_{\text{dry}} = 4 \\ 1.00 & \text{if } W_{\text{dry}} \ge 5 \end{cases}
$$

3. **Roll Execution:**
   * Generate a uniform random float $u \in [0, 1)$.
   * If $u < P_{\text{spawn}}(W_{\text{dry}})$: spawn Boss Project, reset `dryWeeksCount = 0`.
   * Else: increment `dryWeeksCount += 1`.

### 7.2 Eligible Task Selection Algorithm

1. Gather all non-archived tasks with `effortTier == HARD` whose `id` is not in `rejectedTaskIds` and whose parent skill is not archived.
2. **Fallback:** If zero `HARD` tasks exist, prompt the user with a banner (*"A Boss Project wants to spawn! Tag at least one Hard task to accept the challenge"*) or optionally fall back to the highest-priority `MEDIUM` task if fallback mode is enabled.
3. **Weighted Selection (Prioritizing Neglected Chores):**
   Assign each candidate task $i$ a selection weight $w_i$:
   * Base weight: $w_i = 1.0$
   * Overdue (`nextDueDate < today`): $w_i \mathrel{+}= 2.0$
   * Not completed in the last 21+ days (or never completed): $w_i \mathrel{+}= 1.5$
   * Parent skill is `AT_RISK` or `RUSTY`: $w_i \mathrel{+}= 1.0$
   Pick one task randomly proportional to $w_i / \sum w_j$.
4. **Activation:**
   * Set `status = ACTIVE`, `activeTaskId = selectedTask.id`.
   * Set `spawnedAtTimestamp = now`, `expiresAtTimestamp = now + 168 hours`.
   * If `selectedTask.isBoostedThisWeek == true`, clear its boost flag and refund `1` to `weeklyBoosts.remaining`.
   * Fire immediate **Boss Project Spawned** local notification and schedule the **24-Hour Expiration Warning**.

### 7.3 Active Boss Mechanics, Victory, Expiration & Re-Rolls

* **Boss Progress Bar (Sub-Tasks):** If the promoted task has $N > 0$ sub-tasks, display Boss HP as:

$$
\text{HP Remaining (\%)} = \left(1 - \frac{N_{\text{completed}}}{N}\right) \times 100\%
$$

Completing the task itself brings HP to $0\%$.

* **Victory (Completed before `expiresAtTimestamp`):**
  * Awards $k = 2.5\times$ XP multiplier on completion.
  * Increments `currentBossWinStreak` (updating `longestBossWinStreak`), logs Boss Victory analytics, and evaluates Boss Slayer achievements.
  * Transitions `status = COOLDOWN`, `cooldownUntilWeek = currentISOWeek + 2 weeks`, clears `rejectedTaskIds`.
* **Expiration (Timer hits `expiresAtTimestamp` without completion):**
  * Zero XP penalty to user or skills; resets `currentBossWinStreak = 0`.
  * Logs a Boss Expiration in analytics.
  * Transitions `status = COOLDOWN`, `cooldownUntilWeek = currentISOWeek + 4 weeks` (1-month wait), clears `rejectedTaskIds`.
* **Re-Roll Token Consumption:**
  * Available only while `status == ACTIVE`, `tokens.rerollTokens >= 1`, and at least one other eligible Hard task exists.
  * Deducts `1` Re-Roll Token, appends `activeTaskId` to `rejectedTaskIds`, runs Section 7.2 selection, and resets `spawnedAtTimestamp = now` and `expiresAtTimestamp = now + 168 hours`.

---

## 8. Task Scheduling, In-Task Utilities & Logging Integrity

### 8.1 Four Scheduling Modes

| Mode | Recurrence & Overdue Logic | Behavior on Completion |
| ----- | ----- | ----- |
| **Fixed Schedule** | Supports Daily, Specific Weekdays, Every $N$ Weeks, or Specific Day of Month (clamped to month end for 29–31). Overdue tasks collapse into 1 overdue instance rather than spawning duplicate debt copies. | Advances `nextDueDate` to the **next scheduled occurrence strictly after `today`**. |
| **Rolling Intervals** | Defined by interval $N$ days ($N \ge 1$). Shows as due when `today >= nextDueDate`. Never creates stacked overdue duplicates. | Sets `nextDueDate = today + N days`. |
| **Repeatable Anytime** | `nextDueDate = null`. Always available in task list; never overdue. | Remains immediately available for future completions. |
| **One-Off Tasks** | Optional target `nextDueDate` (can be undated). Shows as overdue if dated and `nextDueDate < today`. | Marks `isArchived = true` and moves to Completed History. |

*(For recurring tasks with sub-task checklists, completing the parent task resets all sub-task `isCompleted` flags to `false` for the next cycle.)*

### 8.2 In-Task Utilities & Low-Energy Support

1. **Built-In Timer / Stopwatch & Pace Mode:**
   * Only one `ActiveTimer` runs at a time (warn before switching tasks).
   * Calculates elapsed time dynamically as $t_{\text{elapsed}} = \text{accumulatedSeconds} + (\text{now} - \text{startedAtTimestamp})$ when `state == RUNNING` (survives OS backgrounding and full app restarts).
   * **Duration Display Mode (`DURATION_ADDITIVE` / `DURATION_ONLY` / Standard):** Classic count-up stopwatch displaying live accumulated Duration XP (capped at $180$ minutes).
   * **Speed Pace Display Mode (`SPEED_BONUS`):** Par Countdown & Live Speed Bonus Meter showing remaining time until `targetMinutes`, current projected Speed Bonus XP (ticking down smoothly after the $50\%$ peak-bonus mark), and seamless switch into a zero-penalty **Overtime** indicator if `targetMinutes` is exceeded.
2. **Sub-Task Checklists:** Supports adding, reordering, toggling, and deleting sub-tasks with persistent partial progress across sessions.
3. **Quick Pick / Randomizer:** Draws strictly from the currently visible/filtered task list, slightly favoring due/overdue tasks and tasks in `AT_RISK`/`RUSTY` skills, with unlimited free *"Pick Another"* spins.
4. **Energy Filter:**
   * **Low Energy:** `effortTier == EASY` OR (`estimatedMinutes != null` AND `estimatedMinutes <= 10`) OR (`targetMinutes != null` AND `targetMinutes <= 10`).
   * **Due Today / Overdue:** `nextDueDate != null` AND `nextDueDate <= today`.
   * **Rust Recovery:** Parent skill `rustStatus IN (AT_RISK, RUSTY)`.
   * **Skill Filter:** Filter by one or more specific skills.

### 8.3 Logging Integrity: Undo vs. No Retroactive Logging

* **No Retroactive Logging:** Users cannot pick past dates when completing tasks. Every `CompletionRecord` stamps `localDate = today`.
* **Same-Day Undo Transaction:** Available via immediate Undo toast and Today's Completion Log for any non-undone record where `localDate == today`. Executing Undo atomically reverses XP, recalculates levels/ranks, restores `nextDueDate` (or unarchives `ONE_OFF`), refunds same-week Boosts, restores `RUSTY` status if no other completion occurred in that skill today, and reactivates an unexpired Boss Project. Latched achievement rewards (`rewardGranted == true`) are never re-granted on re-completion.

---

## 9. Local Notification Scheduler

Implement a `NotificationSyncService` that clears and reschedules local OS notifications whenever tasks, XP, streaks, skills, Boss Projects, Vacation Mode, or Quiet Hours change:

1. **Daily XP Goal Nudge:** Fires at `settings.dailyNudgeTime` **only if** `todayXP < activeDailyXPGoal` AND `!vacation.isActive`. Canceled immediately when `todayXP >= activeDailyXPGoal`. Pre-scheduled up to 7 days ahead.
2. **Skill Rust Warning:** Scheduled for the exact date each active skill reaches $2$ days (and $1$ day) remaining before turning Rusty; shifted forward automatically during Vacation Mode.
3. **Task-Specific Reminders:** Fires on `nextDueDate` at `reminderTime` for individual scheduled tasks.
4. **Boss Project Alerts:** Immediate spawn alert plus a 24-hour expiration warning (`expiresAtTimestamp - 24 hours`), canceled upon victory or Re-Roll.
5. **Quiet Hours Enforcement:** Any notification timestamp $T$ falling inside `[quietHoursStart, quietHoursEnd]` is deferred to `quietHoursEnd`.

---

## 10. Comprehensive Achievement, Badge & Title Encyclopedia

**Habitual** ships with **134 distinct Accomplishments** across **12 Categories** and **5 Rarity Tiers** (`BRONZE`, `SILVER`, `GOLD`, `PLATINUM`, `MYTHIC`), plus **14 Hidden / Secret Feats**. Achievements evaluate automatically after every task completion, day-boundary reconciliation, level-up, and Boss Project event.

### Tier Distribution & Reward Policy

* **Bronze (Tier I):** Early onboarding wins and first-week discoveries.
* **Silver (Tier II):** Solid multi-week routines and meaningful habit formation.
* **Gold (Tier III):** Multi-month consistency, skill depth, and challenging milestones (often awards Titles or Re-Roll Tokens).
* **Platinum (Tier IV):** Year-scale mastery and major life-changing benchmarks (awards elite Titles and Re-Roll Tokens).
* **Mythic (Tier V):** Multi-year legendary feats proving lasting personal transformation (awards iconic Titles and Re-Roll Tokens).

*(All Re-Roll Token rewards are permanently latched via `rewardGranted = true` and convert into $+200$ Profile XP if the user is at the 3-Token cap.)*

---

### Category 1: Consistency & Streak Legends (15 Badges)

| ID | Badge Name | Tier | Unlock Condition | Reward |
| ----- | ----- | ----- | ----- | ----- |
| `stk_1` | Day One | Bronze | Meet your Daily XP Goal for the first time | — |
| `stk_3` | First Spark | Bronze | Reach a 3-day streak | — |
| `stk_7` | Week Warrior | Bronze | Reach a 7-day streak | — |
| `stk_14` | Fortnight Focus | Silver | Reach a 14-day streak | Title: *the Consistent* |
| `stk_30` | Monthly Momentum | Silver | Reach a 30-day streak | $+1$ Re-Roll Token |
| `stk_60` | Two-Month Forge | Gold | Reach a 60-day streak | — |
| `stk_90` | Quarter Keeper | Gold | Reach a 90-day streak | $+1$ Re-Roll Token + Title: *Keeper of the Flame* |
| `stk_180` | Half-Year Anchor | Platinum | Reach a 180-day streak | $+1$ Re-Roll Token |
| `stk_365` | Solar Cycle | Platinum | Reach a 365-day streak | $+1$ Re-Roll Token + Title: *the Unbroken* |
| `stk_500` | Five Hundred Strong | Mythic | Reach a 500-day streak | $+1$ Re-Roll Token |
| `stk_730` | Two-Year Titan | Mythic | Reach a 730-day streak | $+1$ Re-Roll Token + Title: *Force of Nature* |
| `stk_1000` | Millennial Flame | Mythic | Reach a 1,000-day streak | $+1$ Re-Roll Token + Title: *Immortal Rhythm* |
| `days_100` | Century of Effort | Silver | Accumulate 100 total `GOAL_MET` days (non-consecutive allowed) | — |
| `days_500` | Five Hundred Victories | Gold | Accumulate 500 total `GOAL_MET` days | $+1$ Re-Roll Token |
| `days_1000` | Thousand-Day Life | Mythic | Accumulate 1,000 total `GOAL_MET` days | $+1$ Re-Roll Token + Title: *the Relentless* |

---

### Category 2: Lifetime Volume & Effort Mastery (16 Badges)

| ID | Badge Name | Tier | Unlock Condition | Reward |
| ----- | ----- | ----- | ----- | ----- |
| `vol_1` | First Step | Bronze | Complete your 1st chore | — |
| `vol_25` | Getting Traction | Bronze | Complete 25 total chores | — |
| `vol_100` | Centurion | Silver | Complete 100 total chores | — |
| `vol_500` | Five Hundred Done | Silver | Complete 500 total chores | — |
| `vol_1000` | One Thousand Strong | Gold | Complete 1,000 total chores | $+1$ Re-Roll Token + Title: *Doer of Things* |
| `vol_2500` | Relentless Engine | Gold | Complete 2,500 total chores | — |
| `vol_5000` | Five Thousand Deeds | Platinum | Complete 5,000 total chores | $+1$ Re-Roll Token |
| `vol_10000` | Ten Thousand Mastery | Mythic | Complete 10,000 total chores | $+1$ Re-Roll Token + Title: *Living Engine* |
| `vol_25000` | Monument of Upkeep | Mythic | Complete 25,000 total chores | $+1$ Re-Roll Token |
| `hard_10` | Heavy Lifter | Bronze | Complete 10 Hard-tier tasks | — |
| `hard_50` | Grit & Grind | Silver | Complete 50 Hard-tier tasks | — |
| `hard_200` | Mountain Mover | Gold | Complete 200 Hard-tier tasks | $+1$ Re-Roll Token + Title: *Mountain Mover* |
| `hard_500` | Atlas | Platinum | Complete 500 Hard-tier tasks | $+1$ Re-Roll Token + Title: *Atlas* |
| `xp_10k` | Ten Thousand XP | Bronze | Earn 10,000 lifetime Profile XP | — |
| `xp_100k` | Six-Figure Upkeep | Gold | Earn 100,000 lifetime Profile XP | $+1$ Re-Roll Token |
| `xp_1m` | Millionaire of Order | Mythic | Earn 1,000,000 lifetime Profile XP | $+1$ Re-Roll Token + Title: *Architect of Order* |

---

### Category 3: Boss Project Slayer & Conquest (13 Badges)

| ID | Badge Name | Tier | Unlock Condition | Reward |
| ----- | ----- | ----- | ----- | ----- |
| `boss_1` | Giant Killer | Bronze | Defeat your 1st Boss Project | $+1$ Re-Roll Token + Title: *Giant Killer* |
| `boss_3` | Boss Hunter | Silver | Defeat 3 Boss Projects | $+1$ Re-Roll Token |
| `boss_6` | Dread Breaker | Silver | Defeat 6 Boss Projects | $+1$ Re-Roll Token |
| `boss_12` | Year of Conquest | Gold | Defeat 12 Boss Projects | $+1$ Re-Roll Token + Title: *Boss Hunter* |
| `boss_25` | Titan Slayer | Platinum | Defeat 25 Boss Projects | $+1$ Re-Roll Token + Title: *Titan Breaker* |
| `boss_50` | Apex Conqueror | Mythic | Defeat 50 Boss Projects | $+1$ Re-Roll Token + Title: *Dread Bane* |
| `boss_100` | Sovereign of Giants | Mythic | Defeat 100 Boss Projects | $+1$ Re-Roll Token + Title: *Unstoppable Force* |
| `boss_fast_24` | Blitzkrieg | Silver | Defeat a Boss Project within 24 hours of spawn | — |
| `boss_fast_6` | Instant Execution | Gold | Defeat a Boss Project within 6 hours of spawn | Title: *First Strike* |
| `boss_stk_3` | Unbroken Hunt | Silver | Defeat 3 Boss Projects in a row with zero expirations | — |
| `boss_stk_10` | Flawless Campaign | Platinum | Defeat 10 Boss Projects in a row with zero expirations | $+1$ Re-Roll Token |
| `boss_sub_5` | Piece by Piece | Bronze | Defeat a Boss Project that has at least 5 sub-tasks | — |
| `boss_no_reroll_5` | Play the Hand Dealt | Gold | Defeat 5 Boss Projects in a row without spending a Re-Roll Token | $+1$ Re-Roll Token |

---

### Category 4: Beat the Clock & Speed Mastery (11 Badges)

| ID | Badge Name | Tier | Unlock Condition | Reward |
| ----- | ----- | ----- | ----- | ----- |
| `spd_1` | Under Par | Bronze | Earn your 1st Speed Bonus | — |
| `spd_10` | Brisk Pace | Bronze | Earn 10 Speed Bonuses | — |
| `spd_50` | Beat the Clock | Silver | Earn 50 Speed Bonuses | Title: *Quickstep* |
| `spd_100` | Speed Demon | Gold | Earn 100 Speed Bonuses | $+1$ Re-Roll Token + Title: *Time Bender* |
| `spd_300` | Velocity Master | Platinum | Earn 300 Speed Bonuses | $+1$ Re-Roll Token + Title: *Velocity Master* |
| `spd_1000` | Chronomancer | Mythic | Earn 1,000 Speed Bonuses | $+1$ Re-Roll Token + Title: *Chronomancer* |
| `spd_max_10` | Peak Efficiency | Silver | Hit the maximum ($50\%$ time saved) Speed Bonus cap 10 times | — |
| `spd_max_50` | Razor Sharp | Gold | Hit the maximum Speed Bonus cap 50 times | $+1$ Re-Roll Token |
| `spd_boss` | Speedrun the Giant | Gold | Defeat a Boss Project while also earning a Speed Bonus on it | Title: *Boss Speedrunner* |
| `spd_saved_10h` | Reclaimed Hours | Silver | Save 10 cumulative hours under par time across `SPEED_BONUS` tasks | — |
| `spd_saved_100h` | Master of Time | Platinum | Save 100 cumulative hours under par time across `SPEED_BONUS` tasks | $+1$ Re-Roll Token |

---

### Category 5: Deep Work & Endurance Timing (10 Badges)

| ID | Badge Name | Tier | Unlock Condition | Reward |
| ----- | ----- | ----- | ----- | ----- |
| `tmr_1h` | First Hour | Bronze | Log 1 cumulative hour on the Built-In Timer | — |
| `tmr_10h` | Clockwork | Bronze | Log 10 cumulative hours on the Built-In Timer | — |
| `tmr_50h` | Fifty Hours of Focus | Silver | Log 50 cumulative hours on the Built-In Timer | Title: *Clockwork* |
| `tmr_100h` | Century of Time | Gold | Log 100 cumulative hours on the Built-In Timer | $+1$ Re-Roll Token |
| `tmr_250h` | Quarter-Thousand Hours | Gold | Log 250 cumulative hours on the Built-In Timer | Title: *Deep Focus* |
| `tmr_500h` | Five Hundred Hours | Platinum | Log 500 cumulative hours on the Built-In Timer | $+1$ Re-Roll Token |
| `tmr_1000h` | Thousand-Hour Craft | Mythic | Log 1,000 cumulative hours on the Built-In Timer | $+1$ Re-Roll Token + Title: *Timekeeper* |
| `tmr_2500h` | Lifetime Devotion | Mythic | Log 2,500 cumulative hours on the Built-In Timer | $+1$ Re-Roll Token |
| `tmr_ses_60` | Power Hour | Bronze | Complete a single timed task lasting $\ge 60$ minutes | — |
| `tmr_ses_150` | Marathon Session | Gold | Complete a single timed task lasting $\ge 150$ minutes | Title: *Marathoner* |

---

### Category 6: Skill Mastery, Breadth & Polymathy (13 Badges)

| ID | Badge Name | Tier | Unlock Condition | Reward |
| ----- | ----- | ----- | ----- | ----- |
| `skl_10` | Practitioner | Bronze | Reach Level 10 in any 1 skill | — |
| `skl_25` | Specialist | Silver | Reach Level 25 in any 1 skill | $+1$ Re-Roll Token |
| `skl_50` | Veteran of Craft | Gold | Reach Level 50 in any 1 skill | $+1$ Re-Roll Token |
| `skl_75` | True Master | Platinum | Reach Level 75 in any 1 skill | $+1$ Re-Roll Token |
| `skl_100` | Virtuoso | Mythic | Reach Level 100 in any 1 skill (1st Prestige Star) | $+1$ Re-Roll Token + Title: *Virtuoso* |
| `skl_prestige_3` | Three-Star Legend | Mythic | Earn 3 Prestige Stars across any skills | $+1$ Re-Roll Token |
| `poly_3_5` | Balanced Start | Bronze | Reach Level 5 in 3 different skills | — |
| `poly_5_10` | Jack of All Trades | Silver | Reach Level 10 in 5 different skills | $+1$ Re-Roll Token + Title: *Jack of All Trades* |
| `poly_6_25` | Renaissance Adult | Gold | Reach Level 25 in 6 different skills | $+1$ Re-Roll Token + Title: *Polymath* |
| `poly_8_40` | Full-Spectrum Steward | Platinum | Reach Level 40 in 8 different skills | $+1$ Re-Roll Token |
| `poly_10_50` | Master of All Domains | Mythic | Reach Level 50 in 10 different skills | $+1$ Re-Roll Token + Title: *Grand Polymath* |
| `skl_custom` | Self-Authored | Bronze | Create a custom Skill from scratch and reach Level 5 in it | — |
| `skl_day_5` | Cross-Trained | Silver | Complete tasks in 5 different skills on the same calendar day | — |

---

### Category 7: Rust Resistance & Phoenix Recoveries (10 Badges)

| ID | Badge Name | Tier | Unlock Condition | Reward |
| ----- | ----- | ----- | ----- | ----- |
| `rst_rec_1` | Wipe the Slate | Bronze | Recover a `RUSTY` skill for the 1st time | — |
| `rst_rec_5` | Polish & Shine | Bronze | Recover a `RUSTY` skill 5 times | — |
| `rst_rec_15` | Rust Buster | Silver | Recover a `RUSTY` skill 15 times | $+1$ Re-Roll Token + Title: *Rustbane* |
| `rst_rec_50` | Phoenix of Order | Gold | Recover a `RUSTY` skill 50 times | $+1$ Re-Roll Token + Title: *Phoenix of Order* |
| `rst_zero_14` | Clean Slate | Bronze | Maintain 0 Rusty skills for 14 consecutive non-vacation days | — |
| `rst_zero_30` | Zero-Rust Month | Silver | Maintain 0 Rusty skills for 30 consecutive non-vacation days | Title: *the Polished* |
| `rst_zero_90` | Stainless Quarter | Gold | Maintain 0 Rusty skills for 90 consecutive non-vacation days | $+1$ Re-Roll Token |
| `rst_zero_180` | Mirror Finish | Platinum | Maintain 0 Rusty skills for 180 consecutive non-vacation days | $+1$ Re-Roll Token |
| `rst_zero_365` | Stainless Year | Mythic | Maintain 0 Rusty skills for 365 consecutive non-vacation days | $+1$ Re-Roll Token + Title: *Stainless* |
| `rst_save_3` | Triple Rescue | Gold | Recover 3 different `RUSTY` skills on the same calendar day | — |

---

### Category 8: Scheduling & Structure Architects (10 Badges)

| ID | Badge Name | Tier | Unlock Condition | Reward |
| ----- | ----- | ----- | ----- | ----- |
| `sch_fix_100` | Like Clockwork | Silver | Complete 100 `FIXED` schedule tasks | — |
| `sch_fix_500` | Calendar Master | Gold | Complete 500 `FIXED` schedule tasks | — |
| `sch_rol_100` | Rolling Stone | Silver | Complete 100 `ROLLING` interval tasks | — |
| `sch_rol_500` | Rhythm of Maintenance | Gold | Complete 500 `ROLLING` interval tasks | — |
| `sch_any_250` | Micro-Habit Hero | Silver | Complete 250 `REPEATABLE_ANYTIME` tasks | — |
| `sch_one_25` | Project Finisher | Bronze | Complete 25 `ONE_OFF` tasks | — |
| `sch_one_100` | Closure Specialist | Gold | Complete 100 `ONE_OFF` tasks | Title: *Closer* |
| `sub_100` | Checklist Crusher | Silver | Check off 100 sub-tasks across completed tasks | — |
| `sub_1000` | Granular Genius | Platinum | Check off 1,000 sub-tasks across completed tasks | $+1$ Re-Roll Token |
| `qp_50` | Fate Decides | Silver | Complete 50 tasks selected via Quick Pick / Randomizer | Title: *Zero-Friction* |

---

### Category 9: Boost Tactician & Economy Mastery (9 Badges)

| ID | Badge Name | Tier | Unlock Condition | Reward |
| ----- | ----- | ----- | ----- | ----- |
| `bst_10` | First Surge | Bronze | Complete 10 Boosted tasks | — |
| `bst_50` | Power Surge | Silver | Complete 50 Boosted tasks | — |
| `bst_150` | High Voltage | Gold | Complete 150 Boosted tasks | $+1$ Re-Roll Token + Title: *Overcharged* |
| `bst_500` | Perpetual Overdrive | Platinum | Complete 500 Boosted tasks | $+1$ Re-Roll Token |
| `bst_hard_25` | Tactical Strike | Silver | Complete 25 Boosted Hard-tier tasks | — |
| `eco_frz_max` | Ice Vault | Bronze | Hold the maximum 3 Streak Freezes simultaneously | — |
| `eco_vac_max` | Sabbatical Ready | Gold | Hold the maximum 15 Vacation Days simultaneously | Title: *Well-Earned Rest* |
| `eco_vac_use` | Guilt-Free Rest | Bronze | Complete a Vacation Mode trip and return with your streak intact | — |
| `eco_ovf_10` | Cup Runneth Over | Gold | Trigger Token Cap Overflow XP conversion 10 times | — |

---

### Category 10: Rhythm, Energy Resilience & Comebacks (9 Badges)

| ID | Badge Name | Tier | Unlock Condition | Reward |
| ----- | ----- | ----- | ----- | ----- |
| `rhy_dawn_25` | Early Bird | Bronze | Complete 25 tasks between `05:00` and `08:00` local time | — |
| `rhy_dawn_150` | Dawnbreaker | Gold | Complete 150 tasks between `05:00` and `08:00` local time | Title: *Dawnbreaker* |
| `rhy_night_25` | Midnight Oil | Bronze | Complete 25 tasks between `22:00` and `02:00` local time | — |
| `rhy_night_150` | Night Watch | Gold | Complete 150 tasks between `22:00` and `02:00` local time | Title: *Night Watch* |
| `rhy_wknd_20` | Weekend Warrior | Silver | Hit your Daily XP Goal on both Saturday and Sunday for 20 weekends | Title: *Weekend Titan* |
| `rhy_low_1` | Low-Battery Win | Bronze | Hit your Daily XP Goal using **only** Easy-tier tasks | — |
| `rhy_low_25` | Low-Energy Legend | Gold | Hit your Daily XP Goal using only Easy-tier tasks on 25 different days | Title: *Low-Energy Legend* |
| `rhy_comeback` | Comeback Kid | Silver | Rebuild a 14-day streak after previously breaking a streak of $\ge 14$ days | Title: *the Resilient* |
| `rhy_overdrive_10` | Double Down | Gold | Earn $\ge 200\%$ of your Daily XP Goal on 10 different days | — |

---

### Category 11: Calendar & Life-Journey Anniversaries (8 Badges)

| ID | Badge Name | Tier | Unlock Condition | Reward |
| ----- | ----- | ----- | ----- | ----- |
| `cal_newyear` | Day One of the Year | Silver | Meet your Daily XP Goal on January 1st | — |
| `cal_perfect_wk` | Perfect Week | Bronze | Meet your Daily XP Goal Mon–Sun (7/7 days, no Freezes) | — |
| `cal_perfect_mo` | Perfect Month | Gold | Meet your Daily XP Goal every single day of a full calendar month (no Freezes/Vacation) | $+1$ Re-Roll Token |
| `cal_4seasons` | Four Seasons | Gold | Meet your Daily XP Goal at least 20 days in Winter, Spring, Summer, and Fall | Title: *All-Season Steward* |
| `cal_anniv_1` | One Year Habitual | Platinum | Log a completion at least 365 days after `firstActivityDate` | $+1$ Re-Roll Token + Title: *Year-One Veteran* |
| `cal_anniv_2` | Two Years Habitual | Platinum | Log a completion at least 730 days after `firstActivityDate` | $+1$ Re-Roll Token |
| `cal_anniv_3` | Three Years Habitual | Mythic | Log a completion at least 1,095 days after `firstActivityDate` | $+1$ Re-Roll Token + Title: *Architect of Calm* |
| `cal_backup_1` | Safe & Sound | Bronze | Export your first local JSON save-file backup | — |

---

### Category 12: Hidden / Secret Feats (14 Surprise Badges)

Displayed as `??? — Hidden Feat` in the Badge Cabinet until organically discovered:

| ID | Secret Badge Name | Tier | Secret Trigger Condition | Reward |
| ----- | ----- | ----- | ----- | ----- |
| `sec_bullseye` | Bullseye | Silver | End a day with `xpEarned` equal to the **exact** `activeDailyXPGoal` (not 1 XP over) | Title: *Precision* |
| `sec_buzzer` | Buzzer Beater | Silver | Meet your Daily XP Goal between `23:45` and `23:59` local time | — |
| `sec_boss_buzzer` | At the Eleventh Hour | Gold | Defeat a Boss Project with less than 60 minutes left on its 168-hour timer | Title: *Clutch* |
| `sec_ten_day` | Ten-Task Tornado | Silver | Complete 10 or more distinct tasks in a single calendar day | — |
| `sec_twenty_day` | Whirlwind | Platinum | Complete 20 or more distinct tasks in a single calendar day | $+1$ Re-Roll Token |
| `sec_4x_xp` | Supernova Day | Gold | Earn $\ge 400\%$ of your Daily XP Goal in a single calendar day | — |
| `sec_quad_mode` | All Four Winds | Silver | Complete one `FIXED`, one `ROLLING`, one `REPEATABLE_ANYTIME`, and one `ONE_OFF` task on the same day | — |
| `sec_par_tighten` | Raising the Bar | Silver | Lower a task's `targetMinutes` after 3 max-speed runs and still beat the new stricter par time | — |
| `sec_vac_worker` | Can't Stop, Won't Stop | Bronze | Complete 3 chores voluntarily while Vacation Mode is active | — |
| `sec_all_boost` | Full Battery Drain | Silver | Spend every single one of your Weekly XP Boosts before Wednesday ends | — |
| `sec_sub_10` | Master Checklist | Silver | Complete a single task that has 10 or more checked sub-tasks | — |
| `sec_leap` | Leap of Order | Platinum | Meet your Daily XP Goal on February 29th (Leap Day) | Title: *Time Traveler* |
| `sec_3am` | Witching Hour Upkeep | Bronze | Complete a chore between `03:00` and `03:59` local time | — |
| `sec_full_sweep` | Total Domain Sweep | Platinum | Complete at least one task in **every** active skill (minimum 6 active skills) on the same day | $+1$ Re-Roll Token + Title: *Omni-Keeper* |

---

## 11. Maximum-Depth Analytics Suite

All metrics compute locally from `CompletionRecord` (where `isUndone == false`), `DailySummary`, and `BossProjectHistory`:

1. **Activity Heatmap Calendar (Multi-Month / Full Year):**
   * Each calendar cell renders one of 5 distinct visual states: `GOAL_MET` (intensity scaled by quartiles of daily XP: `100%`, `150%`, `200%+`), `PARTIAL_XP`, `STREAK_FROZEN`, `VACATION`, or `NO_ACTIVITY`.
2. **XP & Effort Analytics:**
   * Total XP across rolling windows: Today, Last 7 Days, Last 30 Days, Current Month, Current Year, All-Time.
   * Rolling daily XP averages (7-day, 30-day, 90-day).
   * Skill XP distribution: raw XP, current level, Mastery Tier, Prestige Stars, and percentage share of total XP per skill.
   * Completion counts & XP share grouped by Effort Tier (`EASY` / `MEDIUM` / `HARD`) and by Scheduling Mode (`FIXED` / `ROLLING` / `REPEATABLE_ANYTIME` / `ONE_OFF`).
3. **Time, Speed & Productivity Patterns:**
   * Total timer minutes/hours logged (All-Time, 30-Day, per Skill) and average duration per task/Effort Tier.
   * **Speed Bonus Telemetry:** Total Speed Bonuses earned, Par Beat Rate (`%` of `SPEED_BONUS` tasks finished under `targetMinutes`), total Speed Bonus XP earned, cumulative time saved under par, and average `%` of target time saved.
   * **Day-of-Week Histogram:** Average completions and XP per weekday (Mon–Sun).
   * **Time-of-Day Distribution:** Buckets (Morning `05:00–11:59`, Afternoon `12:00–16:59`, Evening `17:00–21:59`, Late Night `22:00–04:59`).
   * Top 10 most frequently completed tasks and Top 10 most frequently Boosted tasks.
4. **Streaks, Rust & Survival Metrics:**
   * Current streak, longest all-time streak, average streak length, and total `GOAL_MET` days.
   * Daily Goal Hit Rate (`GOAL_MET / total non-vacation days`) for 30-day, 90-day, and All-Time windows.
   * Total Streak Freezes earned vs. consumed; Total Vacation Days earned vs. taken; Total Overflow XP earned.
   * Current Rusty skill count, Total Rust Recoveries, and Current / Longest Zero-Rust Streak.
5. **Boss Project & Achievement Telemetry:**
   * Total Bosses spawned, defeated, expired, Win Rate `%`, current/longest Boss Win Streak, total Bonus XP earned from Bosses, average time-to-defeat, and Re-Roll Tokens earned vs. spent.
   * Achievement completion `%` overall, per category, and per Rarity Tier (Bronze through Mythic + Hidden discovered count).
6. **Personal Records (PRs) Board:**
   * Highest single-day XP (with date) and highest single-week XP (with ISO week).
   * Most tasks completed in a single day (with date) and most distinct skills touched in a single day.
   * Longest single timed task session (with task name and date).
   * Highest single-task Speed Bonus XP earned and largest `%` under par time.
   * Fastest Boss Project defeat (hours/minutes).

---

## 12. Local Backup, Schema Versioning & Clock Safeguards

### 12.1 Portable Save-File Specification (Export / Import)

* **Format:** Single UTF-8 JSON file (e.g., `habitual-backup-YYYYMMDD-HHMM.json`) optionally compressed.
* **Envelope Structure:**

```json
{
  "appName": "Habitual",
  "schemaVersion": 1,
  "exportedAt": "2026-11-28T21:49:00-06:00",
  "checksumSHA256": "<hex-digest-of-payload>",
  "summary": {
    "profileLevel": 42,
    "milestoneRank": "Rhythm Keeper",
    "totalProfileXP": 44210,
    "currentStreak": 87,
    "skillCount": 9,
    "completionCount": 1142,
    "achievementsUnlocked": 48
  },
  "payload": {
    "userProfile": {},
    "skills": [],
    "tasks": [],
    "activeTimer": null,
    "bossProjectState": {},
    "bossProjectHistory": [],
    "completionRecords": [],
    "dailySummaries": [],
    "achievements": []
  }
}
```

* **Safe Import / Restore Pipeline:**
  1. Parse JSON and verify `appName == "Habitual"`.
  2. Recompute SHA-256 of `payload` and verify against `checksumSHA256` (reject corrupted or truncated files).
  3. Check `schemaVersion`: run sequential local migrations (`v1 -> v2 -> ...`) if older; prompt user to update the app if newer.
  4. Display a **Restore Preview Modal** comparing `summary` metadata against current local state and require explicit confirmation.
  5. Perform an atomic local storage swap, then run `ReconciliationEngine` and `NotificationSyncService`.

### 12.2 Offline Clock-Tamper & Timezone Safeguards

* **Timezone Travel Handling:** Compare `now` against `UserProfile.lastActiveTimestamp`. Allow natural shifts up to $\pm 24$ hours cleanly without flagging tampering, using the user's current local calendar date for `today`.
* **Backward Clock Jump Guardrail:** If the device clock is set backward by more than $24$ hours behind `lastActiveTimestamp`, pause new streak increments and display a non-destructive notice until system time returns to or past `lastActiveTimestamp`.
* **Active Timer Resilience:** If a backward clock jump causes `now - startedAtTimestamp < 0`, clamp that segment to $0$ seconds instead of recording negative duration.

---

## 13. Recommended Build Roadmap & Verification Checklist

Build **Habitual** iteratively in five vertical phases, verifying unit tests at each layer before proceeding:

### Phase 1 — Core Data, Seed Catalog & Progression Engine
* [ ] Implement local persistence schema for `UserProfile`, `Skill`, `Task`, `CompletionRecord`, and `Achievement`.
* [ ] Encode the 14-Domain Starter Catalog (126 starter tasks) as structured seed data with cherry-pick onboarding and full custom CRUD/Archiving.
* [ ] Build all 4 Task Scheduling Modes (`FIXED`, `ROLLING`, `REPEATABLE_ANYTIME`, `ONE_OFF`) with sub-task checklists.
* [ ] Implement Effort Tiers, Duration-Based and Speed-Based (`SPEED_BONUS`) Time XP math, Profile Level Curve (Levels 1–250+ with 25 Milestone Ranks & Paragon tiers), Skill Level Curve (Levels 1–100+ with 10 Mastery Tiers & Prestige Stars), and Equipable Title selector.

### Phase 2 — Daily Loop, Streaks, Rust & Undo
* [ ] Build the chronological multi-day `ReconciliationEngine` (including 5-day, 30-day, and 365-day offline gap tests).
* [ ] Implement Daily XP Goal + next-day Goal Guardrail.
* [ ] Implement Streak Freezes (cap $3$), Vacation Mode (cap $15$ + early refund), and overflow XP conversion.
* [ ] Implement Skill Rust state machine (`ACTIVE` $\rightarrow$ `AT_RISK` $\rightarrow$ `RUSTY` $\rightarrow$ `RECOVERY`), Zero-Rust Streak tracking, and Weekly XP Boost scaling (2/week up to 7/week).
* [ ] Implement atomic same-day Undo rollback and enforce zero retroactive logging.

### Phase 3 — In-Task Utilities & Boss Project Engine
* [ ] Implement persistent `ActiveTimer` supporting both count-up Duration mode (180-minute cap) and Par Countdown / Pace mode (`SPEED_BONUS` with live projected bonus and zero-penalty overtime).
* [ ] Implement Energy Filter and Quick Pick / Randomizer.
* [ ] Build the weekly offline Boss Project Engine (probability ramp, weighted Hard-task selector, 168-hour timer, Boss HP sub-task bar, win streaks, victory/expiry cooldowns, and Re-Roll Tokens).

### Phase 4 — Notifications, 134-Badge Engine & Analytics Suite
* [ ] Build `NotificationSyncService` covering all 5 alert types and Quiet Hours deferral.
* [ ] Implement the event-driven 134-Achievement Engine (all 12 categories, 5 rarity tiers, Hidden Feat masking, Equipable Title unlocks, and latched Re-Roll Token rewards).
* [ ] Build the Analytics Dashboard (Heatmap Calendar, XP/Effort breakdowns, Time/Speed/Productivity histograms, Streak/Rust survival stats, Boss & Badge telemetry, and Personal Records).

### Phase 5 — Local Backup & Edge-Case Hardening
* [ ] Implement versioned JSON Export and SHA-256 validated Import with preview confirmation.
* [ ] Test edge cases: DST transitions, timezone travel, midnight active-session rollovers, Speed Bonus minimum-timer guardrail, Undo after Boss victory, Undo after Rust clearance, latched achievement rewards, and token cap overflow.