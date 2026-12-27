const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toFaDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => FA_DIGITS[Number(d)] ?? d);
}

/** Returns YYYY-MM-DD in Asia/Tehran local time. */
export function getTehranDateKey(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

/** Shifts a YYYY-MM-DD date string by delta days (UTC-safe arithmetic). */
export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function formatPersianDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      timeZone: 'Asia/Tehran',
      month: 'long',
      day: 'numeric',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export function formatPersianWeekdayShort(dateKey: string): string {
  try {
    const [y, m, d] = dateKey.split('-').map(Number);
    const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0));
    return new Intl.DateTimeFormat('fa-IR', {
      timeZone: 'Asia/Tehran',
      weekday: 'short',
    }).format(dt);
  } catch {
    return '';
  }
}

export function formatTimer(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${toFaDigits(String(mins).padStart(2, '0'))}:${toFaDigits(String(secs).padStart(2, '0'))}`;
}

export function formatDurationPersian(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  if (clamped < 60) {
    return `${toFaDigits(clamped)} ثانیه`;
  }
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  if (secs === 0) return `${toFaDigits(mins)} دقیقه`;
  return `${toFaDigits(mins)} دقیقه و ${toFaDigits(secs)} ثانیه`;
}

export function formatScoreNumber(n: number): string {
  const rounded = Math.round(n * 10) / 10;
  return toFaDigits(Number.isInteger(rounded) ? rounded : rounded.toFixed(1));
}

export function formatRelativeFa(iso: string): string {
  try {
    const dt = new Date(iso);
    const diffSec = Math.floor((Date.now() - dt.getTime()) / 1000);
    if (Number.isNaN(diffSec)) return '';
    if (diffSec < 60) return 'همین الان';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${toFaDigits(diffMin)} دقیقه پیش`;
    const diffHour = Math.floor(diffMin / 60);
    if (diffHour < 24) return `${toFaDigits(diffHour)} ساعت پیش`;
    const diffDay = Math.floor(diffHour / 24);
    if (diffDay < 7) return `${toFaDigits(diffDay)} روز پیش`;
    return formatPersianDate(iso);
  } catch {
    return '';
  }
}
