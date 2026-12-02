const RELATIVE_TIME_FMT = new Intl.RelativeTimeFormat('ru', { numeric: 'auto' });
const ABSOLUTE_DATE_FMT = new Intl.DateTimeFormat('ru-RU', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

export function toDateInputValue(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return iso.slice(0, 10);
}

export function formatAbsoluteDate(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return ABSOLUTE_DATE_FMT.format(date);
}

export function formatRelativeDate(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const diffMs = Date.now() - date.getTime();
  if (diffMs < 0) return ABSOLUTE_DATE_FMT.format(date);
  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 60) return 'Только что';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return RELATIVE_TIME_FMT.format(-diffMin, 'minute');
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return RELATIVE_TIME_FMT.format(-diffHr, 'hour');
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return RELATIVE_TIME_FMT.format(-diffDays, 'day');
  return ABSOLUTE_DATE_FMT.format(date);
}
