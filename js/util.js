// Pequenos utilitários partilhados

export const DAY_MS = 86400000;

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function now() {
  return Date.now();
}

const p2 = (n) => (n < 10 ? `0${n}` : `${n}`);

// Data local no formato AAAA-MM-DD. "Hoje" é pedido milhares de vezes por ecrã: a resposta fica guardada
// durante um minuto, no máximo, e nunca passa da meia-noite.
let dayISO = '';
let dayFrom = 0;
let dayTo = 0;
export function todayISO(d) {
  if (d) return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  const t = Date.now();
  if (t < dayFrom || t >= dayTo) {
    const n = new Date(t);
    dayISO = todayISO(n);
    dayFrom = t;
    dayTo = Math.min(t + 60000, new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1).getTime());
  }
  return dayISO;
}

export function isoToDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function isoToMs(iso) {
  return isoToDate(iso).getTime();
}

// Contas com dias: feitas com o número do dia (em UTC), por isso não dependem da hora de verão nem criam datas locais
const dayNum = (iso) => Date.UTC(iso.slice(0, 4), iso.slice(5, 7) - 1, iso.slice(8, 10)) / DAY_MS;
function isoOfDay(n) {
  const d = new Date(n * DAY_MS);
  return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`;
}

export function addDays(iso, n) {
  return isoOfDay(dayNum(iso) + n);
}

export function daysBetween(aIso, bIso) {
  return dayNum(bIso) - dayNum(aIso);
}

// Segunda-feira da semana de uma data (o dia 0, 1/1/1970, foi uma quinta)
export function weekStart(iso) {
  const n = dayNum(iso);
  return isoOfDay(n - ((n + 3) % 7));
}

// Dia da semana de uma data: 0 = domingo
export function weekday(iso) {
  return (dayNum(iso) + 4) % 7;
}

// Aceita "62,5" ou "62.5"
export function parseNum(v) {
  if (v === null || v === undefined) return null;
  const s = String(v).replace(',', '.').trim();
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const nf = new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 2 });
const nf1 = new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 1, minimumFractionDigits: 1 });

export function fmtNum(n) {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return nf.format(Math.round(n * 100) / 100);
}

export function fmt1(n) {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return nf1.format(n);
}

// Criar um formatador do Intl custa muito mais do que usá-lo: cada um é criado uma vez e reaproveitado
const signedFmt = new Map();
export function fmtSigned(n, digits = 1) {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  let f = signedFmt.get(digits);
  if (!f) signedFmt.set(digits, f = new Intl.NumberFormat('pt-PT', { maximumFractionDigits: digits, minimumFractionDigits: digits }));
  const s = f.format(Math.abs(n));
  if (Math.abs(n) < Math.pow(10, -digits) / 2) return s;
  return (n > 0 ? '+' : '−') + s;
}

const dateFmt = new Map();
function dateFormat(opts) {
  const k = JSON.stringify(opts);
  let f = dateFmt.get(k);
  if (!f) dateFmt.set(k, f = new Intl.DateTimeFormat('pt-PT', opts));
  return f;
}
const SHORT = { day: 'numeric', month: 'short' };
const LONG = { weekday: 'long', day: 'numeric', month: 'long' };
const MONTH = { month: 'long', year: 'numeric' };

export function fmtDate(iso, opts = SHORT) {
  if (!iso) return '';
  return dateFormat(opts).format(isoToDate(iso));
}

export function fmtDateLong(iso) {
  return fmtDate(iso, LONG);
}

export function fmtMonthYear(ms) {
  return dateFormat(MONTH).format(new Date(ms));
}

export function fmtDuration(ms) {
  if (!ms || ms < 0) return '0 min';
  const min = Math.round(ms / 60000);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h} h ${String(m).padStart(2, '0')}`;
}

export function fmtClock(sec) {
  sec = Math.max(0, Math.round(sec));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function roundTo(x, step) {
  if (!step) return x;
  return Math.round(x / step) * step;
}

export function clamp(x, a, b) {
  return Math.min(b, Math.max(a, x));
}

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escChar = (c) => ESC[c];
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, escChar);
}

// Espera que as chamadas parem durante ms e só então corre fn. flush: corre já, se houver alguma à espera
export function debounce(fn, ms) {
  let t = null;
  const run = () => { t = null; fn(); };
  const d = () => { clearTimeout(t); t = setTimeout(run, ms); };
  d.cancel = () => { clearTimeout(t); t = null; };
  d.flush = () => { if (t !== null) { clearTimeout(t); run(); } };
  return d;
}

export function mean(arr) {
  if (!arr.length) return null;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

// Regressão linear simples: devolve { slope, intercept }
export function linreg(points) {
  const n = points.length;
  if (n < 2) return null;
  const mx = mean(points.map((p) => p.x));
  const my = mean(points.map((p) => p.y));
  let num = 0;
  let den = 0;
  for (const p of points) {
    num += (p.x - mx) * (p.y - my);
    den += (p.x - mx) ** 2;
  }
  if (den === 0) return null;
  const slope = num / den;
  return { slope, intercept: my - slope * mx };
}

export function plural(n, one, many) {
  return n === 1 ? one : many;
}
