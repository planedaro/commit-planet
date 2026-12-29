/** planet.json, as src/data.mjs of the Action writes it. */
export interface Planet {
  version: number;
  user: string;
  generatedAt: string;
  /** the last day of the data (YYYY-MM-DD) */
  today: string;
  stats: {
    total: number;
    activeDays: number;
    longestStreak: number;
    currentStreak: number;
    /** streaks of five days or more: one butterfly each */
    streaks5: number;
    /** contributions of the last seven days: the fireflies */
    last7: number;
    /** after three days without a contribution the cat sleeps */
    asleep: boolean;
    recent?: { total: number; activeDays: number };
  };
  /** the top three repositories; a private one has no name (null) */
  repos: { name: string | null; count: number }[];
  /** days[i] = [contributions, level 0 to 4] of day i of the year */
  years: { year: number; total: number; days: [number, number][] }[];
}

/** One cube of the collar. */
export interface Day {
  /** 0 Sunday to 6 Saturday */
  weekday: number;
  /** 0 this week, 52 the oldest */
  week: number;
  count: number;
  level: number;
  /** YYYY-MM-DD */
  date: string;
  today: boolean;
  future: boolean;
}
