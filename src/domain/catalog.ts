// ============================================================
// The starter catalog (build guide §4): fourteen life domains, each a
// Skill template with its freshness window and its starter tasks.
//
// Each task is one line: title, tier, recurrence, time XP.
//   tier        E, M or H
//   recurrence  any            Repeatable Anytime
//               daily          Fixed, every day
//               wd:1,4         Fixed, on these weekdays (0 = Sunday)
//               mon:15         Fixed, that day each month (31 = the end)
//               yr:2           Fixed, the 1st of that month each year
//               roll:14        Rolling, every 14 days
//   time XP     NONE, DUR+ (duration additive), DUR (duration only),
//               SPD6 (speed bonus, 6-minute par)
//
// The guide's tables mark "Every 2–3 days" as Fixed: that is Monday,
// Wednesday and Friday here, and "Every 3–4 days" and "Twice weekly" are
// Monday and Thursday. Plain "Weekly" tasks are spread over the week.
// ============================================================

import type { EffortTier, ScheduleMode, ScheduleRule, TimeXPMode } from './types';

export interface CatalogDomain {
  key: string;
  name: string;
  icon: string;
  freshnessDays: number;
  tasks: CatalogTask[];
}

export interface CatalogTask {
  key: string;
  title: string;
  effortTier: EffortTier;
  scheduleMode: ScheduleMode;
  /** The rule, with any anchor date filled in when the task is made. */
  rule: (anchor: string) => ScheduleRule | null;
  recurrence: string;
  timeMode: TimeXPMode | null;
  targetMinutes: number | null;
  estimatedMinutes: number | null;
}

type Line = [title: string, tier: 'E' | 'M' | 'H', recurrence: string, time: string];

const TIER: Record<Line[1], EffortTier> = { E: 'EASY', M: 'MEDIUM', H: 'HARD' };
/** The minutes an untimed duration task is credited with until the person sets their own. */
const ESTIMATE: Record<EffortTier, number> = { EASY: 10, MEDIUM: 25, HARD: 60 };

const RAW: { key: string; name: string; icon: string; freshness: number; lines: Line[] }[] = [
  {
    key: 'kitchen',
    name: 'Kitchen & Culinary',
    icon: 'utensils',
    freshness: 5,
    lines: [
      ['Wipe down counters & stovetop', 'E', 'any', 'SPD6'],
      ['Load or unload dishwasher', 'E', 'any', 'SPD8'],
      ['Hand-wash pots, pans & knives', 'E', 'any', 'SPD10'],
      ['Take out kitchen trash & compost', 'E', 'wd:1,3,5', 'NONE'],
      ['Clear sink & sanitize faucet/drain', 'E', 'daily', 'SPD5'],
      ['Wipe microwave & small appliances', 'E', 'roll:7', 'SPD8'],
      ['Toss expired food & wipe fridge shelves', 'M', 'roll:14', 'DUR+'],
      ['Sweep & spot-mop kitchen floor', 'M', 'wd:0', 'SPD15'],
      ['Organize pantry & check staples', 'M', 'roll:30', 'DUR+'],
      ['Deep-clean oven & range hood', 'H', 'roll:90', 'DUR+'],
      ['Deep-clean & defrost freezer/fridge coils', 'H', 'roll:120', 'DUR+'],
      ['Descale kettle, coffee maker & dishwasher', 'M', 'roll:45', 'NONE'],
    ],
  },
  {
    key: 'laundry',
    name: 'Laundry & Wardrobe',
    icon: 'shirt',
    freshness: 10,
    lines: [
      ['Put away clean clothes (no chair pile)', 'E', 'any', 'SPD10'],
      ['Wash & dry a regular laundry load', 'M', 'roll:5', 'NONE'],
      ['Fold & sort a full basket of laundry', 'M', 'any', 'SPD15'],
      ['Wash & change bedsheets and pillowcases', 'M', 'roll:10', 'NONE'],
      ['Wash bath towels & kitchen linens', 'E', 'roll:7', 'NONE'],
      ['Iron or steam wrinkled garments', 'M', 'any', 'DUR+'],
      ['Clean washing machine drum & lint trap', 'M', 'roll:30', 'NONE'],
      ['Spot-treat stains & hand-wash delicates', 'M', 'roll:14', 'DUR+'],
      ['Seasonal wardrobe rotation & declutter', 'H', 'roll:90', 'DUR+'],
      ['Polish/clean shoes & repair loose buttons', 'H', 'roll:60', 'DUR+'],
    ],
  },
  {
    key: 'living',
    name: 'Living Space & Cleaning',
    icon: 'sparkles',
    freshness: 7,
    lines: [
      ['5-minute living room surface reset', 'E', 'daily', 'SPD5'],
      ['Make bed & clear nightstand', 'E', 'daily', 'SPD3'],
      ['Empty all bathroom & desk wastebaskets', 'E', 'wd:4', 'SPD5'],
      ['Vacuum main floors & rugs', 'M', 'wd:6', 'SPD20'],
      ['Mop hard floors throughout home', 'M', 'roll:10', 'DUR+'],
      ['Clean toilet, sink & bathroom mirror', 'M', 'wd:3', 'SPD15'],
      ['Scrub shower, tub & grout', 'H', 'roll:14', 'DUR+'],
      ['Dust shelves, baseboards & ceiling fans', 'M', 'roll:14', 'DUR+'],
      ['Clean interior windows & glass doors', 'H', 'roll:45', 'DUR+'],
      ['Sanitize doorknobs, light switches & remotes', 'E', 'roll:14', 'SPD8'],
      ['Deep-clean under sofa, bed & heavy furniture', 'H', 'roll:60', 'DUR+'],
    ],
  },
  {
    key: 'home',
    name: 'Home & Property Maintenance',
    icon: 'wrench',
    freshness: 21,
    lines: [
      ['Check & replace burnt-out lightbulbs', 'E', 'roll:30', 'NONE'],
      ['Replace HVAC / air purifier filters', 'M', 'roll:90', 'NONE'],
      ['Test smoke & carbon monoxide detectors', 'E', 'roll:30', 'NONE'],
      ['Flush drains & check under sinks for leaks', 'M', 'roll:60', 'NONE'],
      ['Tighten loose cabinet hinges, handles & screws', 'M', 'roll:60', 'DUR+'],
      ['Clean dryer exhaust vent & vacuum filters', 'H', 'roll:90', 'DUR+'],
      ['Inspect caulking, weatherstripping & seals', 'H', 'roll:120', 'DUR+'],
      ['Touch up wall scuffs, paint chips & trim', 'H', 'roll:180', 'DUR+'],
      ['Flush water heater / inspect breaker panel', 'H', 'roll:180', 'DUR+'],
    ],
  },
  {
    key: 'finance',
    name: 'Personal Finance & Paperwork',
    icon: 'wallet',
    freshness: 14,
    lines: [
      ['Log recent expenses & check balances', 'E', 'wd:1,4', 'SPD8'],
      ['Sort physical mail & shred junk', 'E', 'wd:6', 'SPD8'],
      ['Pay rent, mortgage, or utility bills', 'M', 'mon:1', 'NONE'],
      ['Reconcile credit card statements for errors', 'M', 'mon:15', 'DUR+'],
      ['Audit recurring subscriptions & cancel waste', 'M', 'roll:60', 'DUR+'],
      ['Review monthly budget & savings transfer', 'M', 'mon:31', 'DUR+'],
      ['File receipts, warranties & medical docs', 'M', 'roll:30', 'DUR+'],
      ['Review credit report, insurance & beneficiaries', 'H', 'roll:180', 'DUR+'],
      ['Prepare & organize annual tax documents', 'H', 'yr:2', 'DUR+'],
    ],
  },
  {
    key: 'digital',
    name: 'Digital Hygiene & Tech',
    icon: 'laptop',
    freshness: 14,
    lines: [
      ['Clear email inbox to actionable zero', 'E', 'wd:2,5', 'SPD12'],
      ['Clear desktop, Downloads folder & screenshots', 'E', 'wd:5', 'SPD8'],
      ['Clean keyboard, mouse & monitor/phone screens', 'E', 'roll:14', 'SPD6'],
      ['Unsubscribe from 5+ noisy newsletters', 'E', 'roll:14', 'SPD10'],
      ['Run OS, browser & critical app updates', 'E', 'roll:14', 'NONE'],
      ['Export a Habitual backup & verify drive backups', 'M', 'mon:1', 'NONE'],
      ['Cull duplicate phone photos & clear storage', 'M', 'roll:30', 'DUR+'],
      ['Audit password manager & rotate weak logins', 'H', 'roll:90', 'DUR+'],
      ['Deep-organize folders & archive old projects', 'H', 'roll:90', 'DUR+'],
    ],
  },
  {
    key: 'meals',
    name: 'Meal Prep & Nutrition Upkeep',
    icon: 'carrot',
    freshness: 7,
    lines: [
      ['Draft weekly grocery list from meal plan', 'E', 'wd:6', 'SPD10'],
      ['Complete grocery shopping run', 'M', 'wd:0', 'DUR+'],
      ['Wash, chop & store fresh produce', 'M', 'wd:0', 'SPD20'],
      ['Cook a homemade balanced meal', 'M', 'any', 'DUR+'],
      ['Pack next-day lunch & snacks', 'E', 'wd:1,2,3,4,5', 'SPD10'],
      ['Refill water filter pitcher / wash water bottle', 'E', 'daily', 'NONE'],
      ['Batch-cook lunches or dinners for 3+ days', 'H', 'wd:0', 'DUR+'],
      ['Restock spice rack, oils & dry bulk grains', 'M', 'roll:30', 'NONE'],
    ],
  },
  {
    key: 'body',
    name: 'Body, Grooming & Physical Upkeep',
    icon: 'droplet',
    freshness: 5,
    lines: [
      ['Skincare routine & dental floss', 'E', 'daily', 'NONE'],
      ['Take vitamins / refill weekly pill organizer', 'E', 'wd:0', 'NONE'],
      ['10-minute mobility, stretching, or walk', 'E', 'any', 'DUR+'],
      ['Full workout / strength / cardio session', 'M', 'any', 'DUR+'],
      ['Nail care, beard/hair trim & personal grooming', 'E', 'roll:7', 'SPD12'],
      ['Replace toothbrush head & sanitize grooming tools', 'E', 'roll:60', 'NONE'],
      ['Schedule or attend a medical, dental, or vision checkup', 'H', 'roll:180', 'NONE'],
      ['Audit medicine cabinet & dispose of expired meds', 'M', 'roll:90', 'DUR+'],
    ],
  },
  {
    key: 'mind',
    name: 'Mind, Focus & Daily Reset',
    icon: 'lightbulb',
    freshness: 5,
    lines: [
      ["Evening shutdown: clear desk & prep tomorrow's top 3", 'E', 'daily', 'SPD8'],
      ['10-minute screen-free reflection, journal, or breathwork', 'E', 'any', 'DUR'],
      ['Weekly review: update calendar & prune overdue tasks', 'M', 'wd:0', 'DUR+'],
      ['Read 20+ minutes of a book or study material', 'M', 'any', 'DUR+'],
      ['Clean & reset workspace / cable tidy', 'M', 'roll:14', 'SPD15'],
      ['Monthly life check-in: review goals, habits & energy', 'H', 'mon:31', 'DUR+'],
      ['Deep-focus 60-minute personal skill or project sprint', 'H', 'any', 'DUR+'],
    ],
  },
  {
    key: 'auto',
    name: 'Auto, Transit & Errands',
    icon: 'car',
    freshness: 14,
    lines: [
      ['Clear trash & clutter out of car interior', 'E', 'wd:6', 'SPD6'],
      ['Refuel tank / top up EV charge before low', 'E', 'any', 'NONE'],
      ['Check tire pressure, wiper blades & washer fluid', 'E', 'roll:30', 'SPD10'],
      ['Exterior car wash & windshield clean', 'M', 'roll:21', 'DUR+'],
      ['Vacuum car mats & wipe interior dash/console', 'M', 'roll:30', 'DUR+'],
      ['Drop off returns, packages, donations, or recycling', 'M', 'any', 'NONE'],
      ['Schedule or perform oil change & tire rotation', 'H', 'roll:120', 'NONE'],
      ['Full car detail & trunk organizer reset', 'H', 'roll:90', 'DUR+'],
      ['Renew registration, inspection, or transit pass', 'M', 'roll:180', 'NONE'],
    ],
  },
  {
    key: 'yard',
    name: 'Yard, Garden & Pets',
    icon: 'leaf',
    freshness: 7,
    lines: [
      ['Water houseplants / check soil moisture', 'E', 'wd:1,4', 'SPD8'],
      ['Clean pet bowls, litter box, or habitat', 'E', 'daily', 'SPD6'],
      ['Walk, brush, or play-enrich pet', 'M', 'daily', 'DUR+'],
      ['Mow lawn, edge walkways, or sweep patio/balcony', 'M', 'roll:10', 'DUR+'],
      ['Pull weeds & deadhead garden beds', 'M', 'roll:14', 'DUR+'],
      ['Bathe pet & trim nails / give monthly preventatives', 'H', 'roll:30', 'DUR+'],
      ['Repot overgrown plants & fertilize soil', 'M', 'roll:60', 'DUR+'],
      ['Heavy yard cleanup, gutter clear, or seasonal pruning', 'H', 'roll:90', 'DUR+'],
    ],
  },
  {
    key: 'social',
    name: 'Social, Correspondence & Relationships',
    icon: 'users',
    freshness: 14,
    lines: [
      ['Reply to overdue texts, messages, or personal emails', 'E', 'wd:2,5', 'SPD10'],
      ['Call or voice-note a family member or close friend', 'E', 'wd:0', 'NONE'],
      ['Check birthdays & anniversaries for the next 30 days', 'E', 'mon:1', 'SPD5'],
      ['Plan a hangout, dinner, or coffee catch-up', 'M', 'roll:14', 'NONE'],
      ['Buy/wrap a gift or write a handwritten thank-you card', 'M', 'any', 'DUR+'],
      ['Host friends or family (prep space & hospitality)', 'H', 'any', 'DUR+'],
      ['Reconnect with an old mentor or distant friend', 'M', 'roll:30', 'NONE'],
    ],
  },
  {
    key: 'storage',
    name: 'Storage, Gear & Decluttering',
    icon: 'package',
    freshness: 21,
    lines: [
      ['10-item quick declutter (trash, recycle, or donate)', 'E', 'roll:14', 'SPD10'],
      ['Reset entryway: shoes, keys, coats & bags', 'E', 'wd:1', 'SPD6'],
      ['Organize one junk drawer or cabinet shelf', 'M', 'roll:14', 'SPD20'],
      ['Clean & maintain hobby, sports, or camping gear', 'M', 'roll:45', 'DUR+'],
      ['Sort donation box & load into car/drop-off', 'M', 'roll:30', 'NONE'],
      ['Deep-declutter & reorganize closet', 'H', 'roll:120', 'DUR+'],
      ['Deep-clean & reorganize garage, attic, or storage unit', 'H', 'roll:180', 'DUR+'],
    ],
  },
  {
    key: 'readiness',
    name: 'Seasonal & Emergency Readiness',
    icon: 'shield',
    freshness: 30,
    lines: [
      ['Check flashlight batteries, power banks & first-aid kit', 'E', 'roll:60', 'SPD10'],
      ['Verify fire extinguisher pressure & emergency exits', 'E', 'roll:90', 'NONE'],
      ['Rotate stored emergency water & shelf-stable supplies', 'M', 'roll:180', 'DUR+'],
      ['Update emergency contact sheet & vital document folder', 'M', 'roll:180', 'DUR+'],
      ['Prepare home for extreme weather (winterize / summer prep)', 'H', 'roll:180', 'DUR+'],
      ['Deep-clean seasonal gear (fans, space heaters, AC units)', 'H', 'roll:180', 'DUR+'],
    ],
  },
];

function parseRecurrence(text: string): { mode: ScheduleMode; rule: (anchor: string) => ScheduleRule | null } {
  const [kind, arg = ''] = text.split(':');
  switch (kind) {
    case 'any':
      return { mode: 'REPEATABLE_ANYTIME', rule: () => null };
    case 'daily':
      return { mode: 'FIXED', rule: () => ({ kind: 'daily' }) };
    case 'wd': {
      const days = arg.split(',').map(Number);
      return { mode: 'FIXED', rule: () => ({ kind: 'weekdays', days: [...days] }) };
    }
    case 'mon':
      return { mode: 'FIXED', rule: (anchor) => ({ kind: 'monthly', day: Number(arg), interval: 1, anchor }) };
    case 'yr':
      // The 1st of that month each year: anchored on that month.
      return { mode: 'FIXED', rule: (anchor) => ({ kind: 'monthly', day: 1, interval: 12, anchor: `${anchor.slice(0, 4)}-${arg.padStart(2, '0')}-01` }) };
    case 'roll': {
      const days = Number(arg);
      return { mode: 'ROLLING', rule: () => ({ kind: 'rolling', days }) };
    }
    default:
      throw new Error(`Unknown recurrence ${text}`);
  }
}

function parseTime(text: string): { mode: TimeXPMode | null; target: number | null } {
  if (text === 'NONE') return { mode: null, target: null };
  if (text === 'DUR+') return { mode: 'DURATION_ADDITIVE', target: null };
  if (text === 'DUR') return { mode: 'DURATION_ONLY', target: null };
  const m = /^SPD(\d+)$/.exec(text);
  if (m) return { mode: 'SPEED_BONUS', target: Number(m[1]) };
  throw new Error(`Unknown time mode ${text}`);
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);

export const CATALOG: readonly CatalogDomain[] = RAW.map((d) => ({
  key: d.key,
  name: d.name,
  icon: d.icon,
  freshnessDays: d.freshness,
  tasks: d.lines.map(([title, tier, recurrence, time]) => {
    const { mode, rule } = parseRecurrence(recurrence);
    const t = parseTime(time);
    const effortTier = TIER[tier];
    return {
      key: `${d.key}.${slug(title)}`,
      title,
      effortTier,
      scheduleMode: mode,
      rule,
      recurrence,
      timeMode: t.mode,
      targetMinutes: t.target,
      estimatedMinutes: t.mode === 'SPEED_BONUS' ? t.target : t.mode === 'DURATION_ONLY' ? 10 : t.mode ? ESTIMATE[effortTier] : null,
    };
  }),
}));

export function catalogDomain(key: string): CatalogDomain | undefined {
  return CATALOG.find((d) => d.key === key);
}

export function catalogTask(key: string): { domain: CatalogDomain; task: CatalogTask } | undefined {
  const domain = catalogDomain(key.split('.')[0] ?? '');
  const task = domain?.tasks.find((t) => t.key === key);
  return domain && task ? { domain, task } : undefined;
}

/** Every starter task, 120 in the guide's tables. */
export const CATALOG_TASK_COUNT = CATALOG.reduce((n, d) => n + d.tasks.length, 0);
