// The words under and behind the picture, one entry per language.
// To add a language, copy one entry, translate it and add its name to `language` in action.yml and README.md.

const plural = (n, one, many) => (n === 1 ? one : many);

export const TEXT = {
  en: {
    locale: 'en-US',
    /** One sentence that says what the picture shows, for screen readers. */
    alt: ({ year, total, activeDays, longestStreak }, n) =>
      `My commit planet for ${year}, last 53 weeks: ${n(total)} ${plural(total, 'contribution', 'contributions')} on ${activeDays} ${plural(activeDays, 'day', 'days')}, longest streak ${longestStreak} ${plural(longestStreak, 'day', 'days')}.`,
    asleep: 'The cat planet is asleep: no contributions in the last three days.',
    streak: (days) => `${days}-day streak right now.`,
    waiting: 'Awake and waiting for the next commit.',
    caption: ({ total, activeDays, longestStreak }, n) => [
      `${n(total)} ${plural(total, 'contribution', 'contributions')} in the last year`,
      `${activeDays} active ${plural(activeDays, 'day', 'days')}`,
      `longest streak ${longestStreak} ${plural(longestStreak, 'day', 'days')}`,
    ],
    captionAsleep: '💤 asleep',
  },
  tr: {
    locale: 'tr-TR',
    alt: ({ year, total, activeDays, longestStreak }, n) =>
      `${year} commit gezegenim, son 53 hafta: ${activeDays} günde ${n(total)} katkı, en uzun seri ${longestStreak} gün.`,
    asleep: 'Kedi gezegen uyuyor: son üç günde katkı yok.',
    streak: (days) => `Şu an ${days} günlük seri sürüyor.`,
    waiting: "Uyanık, sıradaki commit'i bekliyor.",
    caption: ({ total, activeDays, longestStreak }, n) => [
      `son bir yılda ${n(total)} katkı`,
      `${activeDays} aktif gün`,
      `en uzun seri ${longestStreak} gün`,
    ],
    captionAsleep: '💤 uyuyor',
  },
};
