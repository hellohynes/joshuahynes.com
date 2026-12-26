// The numbers a day card and a week popover list under "Github activity". Pure: no DOM, React or Vite imports.
import type { WeekActivity } from './activity.ts'
import { count, withYear } from './format.ts'

export type Figure = { icon: 'commit' | 'pull-request' | 'document'; text: string }

/** The date of `day` (0 is Sunday) in the week that starts on `weekStart`, as "Oct 25, 2026". */
export const dayTitle = (weekStart: string, day: number): string => withYear(weekStart, day)

const sum = (days: readonly (number | null)[]) => days.reduce<number>((total, n) => total + (n ?? 0), 0)

/**
 * The rows for one day. Contributions are counted per day; pull requests and documents only per week, so those rows say
 * "this week". Documents are left out for weeks before they were counted.
 */
export function dayFigures(week: WeekActivity, day: number): Figure[] {
  const figures: Figure[] = [
    { icon: 'commit', text: count(week.days[day] ?? 0, 'contribution') },
    { icon: 'pull-request', text: `${count(week.prs, 'pull request')} this week` },
  ]
  if (week.documents !== null) figures.push({ icon: 'document', text: `${count(week.documents, 'agent document')} this week` })
  return figures
}

/** The rows for a whole week: its contributions in total, its pull requests and its documents (where counted). */
export function weekFigures(week: WeekActivity): Figure[] {
  const figures: Figure[] = [
    { icon: 'commit', text: count(sum(week.days), 'contribution') },
    { icon: 'pull-request', text: count(week.prs, 'pull request') },
  ]
  if (week.documents !== null) figures.push({ icon: 'document', text: count(week.documents, 'agent document') })
  return figures
}
