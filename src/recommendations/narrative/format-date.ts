const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

/** "2026-11-17" → "17 Nov 2026" (no Intl dependency on server locale data). */
export function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  const index = Number(month) - 1;
  if (!year || !day || Number.isNaN(index) || !MONTHS[index]) {
    return isoDate;
  }
  return `${Number(day)} ${MONTHS[index]} ${year}`;
}
