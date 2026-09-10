export const IST = 'Asia/Kolkata';

const parts = (iso) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: IST, year: 'numeric', month: 'short', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).formatToParts(new Date(iso)).reduce((a, p) => ((a[p.type] = p.value), a), {});

export const istParts = parts;
export const istDayKey = (iso) => { const p = parts(iso); return `${p.year}-${p.month}-${p.day}`; };
export const istDayLabel = (iso) => { const p = parts(iso); return `${p.day} ${p.month}`; };
export const istTime = (iso) => { const p = parts(iso); return `${p.hour}:${p.minute}:${p.second}`; };
export const istFull = (iso) => { const p = parts(iso); return `${p.day} ${p.month} ${p.year}, ${p.hour}:${p.minute}:${p.second} IST`; };

/** Fractional hour-of-day in IST, for positioning on a 24h axis. */
export const istHourFraction = (iso) => {
  const p = parts(iso);
  return +p.hour + +p.minute / 60 + +p.second / 3600;
};

export const bytes = (n) => {
  const v = Number(n) || 0;
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0, x = v;
  while (x >= 1024 && i < u.length - 1) { x /= 1024; i++; }
  return `${x < 10 && i > 0 ? x.toFixed(1) : Math.round(x)} ${u[i]}`;
};

export const dur = (s) => {
  const v = Math.round(Number(s) || 0);
  if (v < 60) return `${v}s`;
  return `${Math.floor(v / 60)}m ${String(v % 60).padStart(2, '0')}s`;
};

export const num = (n) => (Number(n) || 0).toLocaleString('en-IN');
