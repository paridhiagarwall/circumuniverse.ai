// This is an India-only platform — every date/time shown to a user is
// displayed in IST, regardless of the viewing device's own system timezone,
// with an explicit "IST" tag so it's never ambiguous. `Intl.DateTimeFormat`'s
// `timeZone` option does the actual conversion here (it does not read the
// browser's local zone) — correct for a viewer anywhere in the world, not
// just a same-zone convenience.
const IST_TIME_ZONE = 'Asia/Kolkata';

const istParts = (dateInput, opts) => {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(date.getTime())) return null;
  // en-US, not en-GB: en-GB renders a short month as "Sept" (4 letters)
  // instead of the 3-letter "Sep" this format uses.
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: IST_TIME_ZONE, ...opts }).formatToParts(date);
  const get = (type) => parts.find(p => p.type === type)?.value || '';
  return { date, get };
};

const ORDINAL_SUFFIX = (day) => {
  if (day % 100 >= 11 && day % 100 <= 13) return 'th';
  switch (day % 10) {
    case 1: return 'st';
    case 2: return 'nd';
    case 3: return 'rd';
    default: return 'th';
  }
};

// "3rd Sep, 2026 01:48 AM IST" — full timestamp, per this app's date/time
// format. The IST tag is mandatory system-wide regardless of display style,
// so a viewer in any timezone never has to guess which zone this is in.
export function formatIST(dateInput) {
  const p = istParts(dateInput, {
    day: 'numeric', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true,
  });
  if (!p) return '';
  const { get } = p;
  const day = Number(get('day'));
  return `${day}${ORDINAL_SUFFIX(day)} ${get('month')}, ${get('year')} ${get('hour')}:${get('minute')} ${get('dayPeriod')} IST`;
}

// "yyyy-mm-dd" in IST — for <input type="date"> value/min/max attributes,
// and for date-range comparisons, both of which need this exact format and
// must use IST's calendar date, not the browser's local or UTC date (which
// can be a full day off from IST during the ~5.5hr window after IST
// midnight, since IST is UTC+5:30).
export function getISTDateString(dateInput = new Date()) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  return new Intl.DateTimeFormat('en-CA', { timeZone: IST_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

// Tomorrow's date (IST calendar day), as "yyyy-mm-dd" — for delivery-date
// floors, computed by adding a day in IST rather than in the browser's local
// zone (which the previous implementation did, via Date#setDate — wrong for
// any viewer not in a UTC+5:30-equivalent zone).
export function getISTTomorrowDateString() {
  const now = new Date();
  const istTodayStr = getISTDateString(now);
  const [y, m, d] = istTodayStr.split('-').map(Number);
  // UTC-based arithmetic on the IST calendar date — avoids the local-zone
  // month/day rollover bugs Date#setDate can hit near a DST boundary
  // elsewhere; IST itself has no DST, so this is exact.
  const tomorrow = new Date(Date.UTC(y, m - 1, d + 1));
  return tomorrow.toISOString().slice(0, 10);
}
