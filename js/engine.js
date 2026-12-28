// Cálculos: 1RM estimado, progressão, prescrições, marcos, objetivos, peso corporal
import { BENCH_TARGET, BENCH_NEXT_TOP, BENCH_NEXT_VOLUME, PAUSED_EX, ESTADIO_ONE_OFF,
  EX, DAYS, MU_STAGES, MILESTONES, BAND_LEVELS, PLACE_DAYS, CORE_DAYS, EXTRA_DAYS, PLACES, STOCK_KINDS, PURCHASE_CATEGORIES, MISS_REASONS, APP_VERSION,
} from './data.js';
import { state, rev, trainRev, list, get, local, persistLocal } from './store.js';
import {
  uid, now, todayISO, addDays, daysBetween, weekStart, weekday, isoToMs, roundTo, clamp, mean, linreg, fmtNum, fmt1, fmtSigned, fmtDate, DAY_MS,
} from './util.js';

export const S = () => state.settings;

// ---------- Contas guardadas ----------
// Quase tudo o que aqui se calcula depende só dos dados, do dia de hoje e da previsão do tempo. Enquanto nada disso muda,
// a resposta é a mesma: guarda-se, em vez de percorrer os treinos todos a cada pergunta (o ecrã Hoje faz centenas).
//   cached: para o que depende dos treinos, do plano e do peso. Não pode olhar para habits, stock, compras nem lembretes.
//   cachedAll: para o que depende de qualquer dado.
// O que sai daqui é partilhado por quem pergunta: lê-se, mas não se altera (antes de um sort ou push, faz-se uma cópia).
// Atenção: uma função que use planToday() não se pode guardar assim, porque a resposta muda com o treino que se está a montar.
function memory(version) {
  const saved = new Map();
  let v = -1;
  let day = '';
  let rain;
  return (key, fn) => {
    const v0 = version();
    const day0 = todayISO();
    const rain0 = forecastNow();
    if (v0 !== v || day0 !== day || rain0 !== rain) {
      saved.clear();
      v = v0;
      day = day0;
      rain = rain0;
    }
    if (saved.has(key)) return saved.get(key);
    const out = fn();
    // Se algo mudou durante a conta (por exemplo, passou a meia-noite), a resposta serve mas não se guarda
    if (v0 === v && day0 === day && rain0 === rain) saved.set(key, out);
    return out;
  };
}
export const cached = memory(() => trainRev);
export const cachedAll = memory(() => rev);

const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0); // para datas AAAA-MM-DD, muito mais rápido do que localeCompare
function pushTo(map, key, x) {
  const l = map.get(key);
  if (l) l.push(x); else map.set(key, [x]);
}

// ---------- 1RM estimado (tabela RPE) ----------
// Percentagem do 1RM em função de reps + reps na reserva (passos de 0,5)
const RPE_TABLE = [
  100, 97.8, 95.5, 93.9, 92.2, 90.7, 89.2, 87.8, 86.3, 85.0, 83.7, 82.4, 81.1, 79.9, 78.6, 77.4, 76.2, 75.1, 73.9,
  72.3, 70.7, 69.4, 68.0, 66.7, 65.3, 64.0, 62.6, 61.3, 59.9,
];

export function pct(reps, rpe) {
  const r = rpe === null || rpe === undefined ? 10 : clamp(rpe, 5, 10);
  const eff = Math.max(1, reps + (10 - r));
  const idx = (eff - 1) * 2;
  const last = RPE_TABLE.length - 1;
  let v;
  if (idx >= last) v = Math.max(45, RPE_TABLE[last] - (idx - last) * 1.3);
  else {
    const lo = Math.floor(idx);
    const f = idx - lo;
    v = RPE_TABLE[lo] * (1 - f) + RPE_TABLE[lo + 1] * f;
  }
  return v / 100;
}

export function e1rm(w, reps, rpe) {
  if (!(w > 0) || !(reps > 0)) return null;
  return w / pct(Math.min(reps, 15), rpe);
}

// ---------- Pesos e arredondamentos ----------
export function exInfo(exId, entry) {
  if (EX[exId]) return EX[exId];
  return { name: (entry && entry.name) || 'Exercício', kind: 'free', tier: 'accessory', group: 'outro', cues: [] };
}

export function barStep() {
  const plates = S().plates && S().plates.length ? S().plates : [1.25];
  return Math.min(...plates) * 2;
}

export function incFor(exId) {
  const k = exInfo(exId).kind;
  if (k === 'barbell') return barStep();
  if (k === 'dumbbell') return S().dbStep || 2;
  if (k === 'machine') return S().machineStep || 2.5;
  if (k === 'weighted_bw') return 2.5;
  return 2.5;
}

export function roundW(exId, w) {
  if (w === null || w === undefined) return null;
  const k = exInfo(exId).kind;
  if (k === 'barbell') return Math.max(S().bar, roundTo(w, barStep()));
  if (k === 'weighted_bw') return Math.max(0, roundTo(w, 1.25));
  return Math.max(0, roundTo(w, incFor(exId)));
}

export function usesWeight(kind) {
  return kind === 'barbell' || kind === 'dumbbell' || kind === 'machine' || kind === 'weighted_bw' || kind === 'free';
}

export function restFor(exId) {
  const r = S().rest;
  const tier = exInfo(exId).tier;
  return r[tier] || r.accessory || 90;
}

// ---------- Sessões ----------
// Os treinos, do mais recente para o mais antigo, e arrumados por data e por exercício. Uma só passagem por todos serve
// para as perguntas todas. Em byEx, sets são só as séries a sério feitas (workSets).
function index() {
  return cached('index', () => {
    const all = list('sessions')
      .filter((s) => s.finishedAt)
      .sort((a, b) => byText(b.date, a.date) || (b.startedAt || 0) - (a.startedAt || 0));
    const byDate = new Map();
    const byEx = new Map();
    for (const session of all) {
      pushTo(byDate, session.date, session);
      for (const entry of session.exercises) pushTo(byEx, entry.ex, { session, entry, sets: workSets(entry) });
    }
    return { all, byDate, byEx };
  });
}

export function sessions() {
  return index().all;
}

const NONE = [];
const sessionsOn = (iso) => index().byDate.get(iso) || NONE;
const entriesOf = (exId) => index().byEx.get(exId) || NONE;

// Treinos entre dois dias (inclusive), do mais recente para o mais antigo
function sessionsBetween(from, to) {
  const out = [];
  for (let d = to; d >= from; d = addDays(d, -1)) out.push(...sessionsOn(d));
  return out;
}

export function bodyweightEntries() {
  return cached('bodyweight', () => list('bodyweight').sort((a, b) => byText(a.date, b.date)));
}

// Registo de pesagem: guarda também as pesagens anteriores desse dia (readings)
export function bodyweightRecord(date, kg, ctx = '') {
  const cur = state.bodyweight[date];
  const prev = cur && (cur.deleted ? cur.was : cur);
  const old = prev ? (prev.readings || [{ kg: prev.kg, at: prev.at || prev.updatedAt || null, ctx: prev.ctx || '' }]) : [];
  return { date, kg, at: now(), ctx, readings: [...old, { kg, at: now(), ctx }].slice(-10) };
}

export function bodyweightAt(iso) {
  const all = bodyweightEntries();
  if (!all.length) return S().baseline.bw || 64;
  // A última pesagem até esse dia (procura ao meio, porque estão por ordem); antes da primeira, vale a primeira
  let lo = 0;
  let hi = all.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (all[mid].date <= iso) lo = mid + 1; else hi = mid;
  }
  return all[Math.max(0, lo - 1)].kg;
}

export function latestBodyweight() {
  return bodyweightAt(todayISO());
}

export function workSets(entry) {
  return (entry.sets || []).filter((s) => s.done && s.kind !== 'warm' && s.reps > 0);
}

export function loadOf(exId, set, iso) {
  const k = exInfo(exId).kind;
  if (k === 'weighted_bw') return bodyweightAt(iso) + (set.w || 0);
  if (k === 'bodyweight' || k === 'band' || k === 'hold') return null;
  return set.w || null;
}

export function setE1rm(exId, set, iso) {
  const load = loadOf(exId, set, iso);
  if (load === null) return null;
  return e1rm(load, set.reps, set.rpe);
}

// Melhor desempenho por sessão para um exercício (ordem cronológica)
export function exerciseHistory(exId) {
  return cached(`hist ${exId}`, () => buildHistory(exId));
}

function buildHistory(exId) {
  const out = [];
  const perSession = new Map(); // treino → séries deste exercício (o mesmo exercício pode aparecer duas vezes)
  for (const { session, entry, sets } of entriesOf(exId)) if (!entry.otherMachine) pushTo(perSession, session, sets);
  for (const [s, groups] of [...perSession].reverse()) {
    let best = null; let bestSet = null; let maxReps = 0; let maxRepsSet = null; let volume = 0; let sets = 0; let maxW = null;
    for (const g of groups) {
      for (const set of g) {
        sets++;
        const v = setE1rm(exId, set, s.date);
        if (v !== null && (best === null || v > best)) { best = v; bestSet = set; }
        if (set.reps > maxReps) { maxReps = set.reps; maxRepsSet = set; }
        const load = loadOf(exId, set, s.date);
        if (load) volume += load * set.reps;
        if (set.w !== null && set.w !== undefined && (maxW === null || set.w > maxW)) maxW = set.w;
      }
    }
    if (!sets) continue;
    out.push({ date: s.date, sessionId: s.id, e1rm: best, bestSet, maxReps, maxRepsSet, volume, sets, maxW, deload: !!s.deload });
  }
  return out;
}

export function benchHistory() {
  return cached('benchHistory', buildBenchHistory);
}

function buildBenchHistory() {
  const b = S().baseline;
  const pts = [];
  if (b && b.bench && b.bench.w) {
    pts.push({
      date: b.date || todayISO(), e1rm: e1rm(b.bench.w, b.bench.reps, b.bench.rpe), baseline: true,
      bestSet: { w: b.bench.w, reps: b.bench.reps, rpe: b.bench.rpe },
    });
  }
  for (const h of exerciseHistory('bench')) if (h.e1rm) pts.push(h);
  return pts.sort((a, b) => byText(a.date, b.date));
}

// ---------- Curvas dos gráficos do Progresso ----------
// Os treinos de deload são leves de propósito e não dizem nada sobre a força: nunca entram nas linhas, senão pareciam uma queda.
// Ficam à parte, para o gráfico os assinalar.

// Bench press: em cada treino, o 1RM estimado desse dia (e1rm) e o 1RM da app nessa altura (now: o melhor dos últimos 5 treinos).
// A linha do gráfico é o now, porque um dia mais fraco não é perder força
export function benchCurve() {
  return cached('benchCurve', () => {
    const pts = benchHistory().filter((p) => !p.deload);
    return pts.map((p, i) => ({ ...p, now: Math.max(...pts.slice(Math.max(0, i - 4), i + 1).map((x) => x.e1rm)) }));
  });
}

// A série mais pesada de cada treino, à parte para o dia pesado (Supera A) e para o dia de volume (Supera B)
export function benchLoads() {
  return cached('benchLoads', () => {
    const out = { heavy: [], volume: [] };
    for (const { session, entry, sets } of [...entriesOf('bench')].reverse()) {
      if (session.deload || entry.otherMachine || !sets.length) continue;
      const set = sets.reduce((a, x) => ((x.w || 0) > (a.w || 0) || (x.w === a.w && x.reps > a.reps) ? x : a));
      const kind = (entry.slotId || '').startsWith('A_') || sets.some((x) => x.kind === 'top') ? 'heavy' : 'volume';
      out[kind].push({ date: session.date, sessionId: session.id, set });
    }
    return out;
  });
}

// Reps (ou segundos) de um exercício em cada treino: a melhor série sem elástico (plain) e a melhor com elástico (band).
// Nas tentativas falhadas de muscle-up as 0 reps também contam: mostram que tentaste
export function repsCurve(exId) {
  return cached(`reps ${exId}`, () => {
    const tries = ['muscle_up', 'mu_band'].includes(exId);
    const own = exInfo(exId).kind === 'band'; // exercícios que são sempre com elástico
    const top = (l) => (l.length ? l.reduce((a, x) => (x.reps > a.reps ? x : a)) : null);
    const out = new Map();
    for (const { session, entry } of [...entriesOf(exId)].reverse()) {
      if (entry.otherMachine) continue;
      const sets = (entry.sets || []).filter((x) => x.done && x.kind !== 'warm' && (x.reps > 0 || (tries && x.reps === 0)));
      if (!sets.length) continue;
      const p = out.get(session) || { date: session.date, sessionId: session.id, deload: !!session.deload, plain: null, band: null };
      p.plain = top([p.plain, ...sets.filter((x) => own || !x.band)].filter(Boolean));
      p.band = top([p.band, ...sets.filter((x) => !own && x.band)].filter(Boolean));
      out.set(session, p);
    }
    return [...out.values()];
  });
}

// Caminho para o primeiro muscle-up, de 0 a 1: a média dos marcos, contando em cada um as reps que já fizeste (3 de 5 reps são
// 60% desse marco). Como conta o teu melhor, nunca desce. steps: os treinos com exercícios dos marcos e o que cada um acrescentou
export function muPath() {
  return cachedAll('muPath', () => {
    const core = MILESTONES.filter((m) => !m.bonus);
    const best = Object.fromEntries(core.map((m) => [m.id, 0]));
    const steps = [];
    const add = (step, found) => {
      const gains = [];
      for (const [m, reps] of found) {
        if (reps <= best[m.id] || best[m.id] >= m.reps) continue;
        gains.push({ id: m.id, label: m.label, goal: m.reps, from: best[m.id], to: Math.min(reps, m.reps) });
        best[m.id] = Math.min(reps, m.reps);
      }
      const share = best.mu1 >= 1 ? 1 : core.reduce((a, m) => a + best[m.id] / m.reps, 0) / core.length;
      steps.push({ ...step, gains, share });
    };
    const events = [...sessions()].reverse().map((s) => ({ date: s.date, s }));
    for (const m of core) {
      const hand = get('milestones', m.id);
      if (hand && hand.achieved && hand.date) events.push({ date: hand.date, hand: m });
    }
    events.sort((a, b) => byText(a.date, b.date));
    const b = S().baseline;
    const first = events.length ? events[0].date : todayISO();
    add({ date: b.date && b.date < first ? b.date : first, start: true }, core.filter((m) => m.baseline).map((m) => [m, b.pullups || 0]));
    for (const { date, s, hand } of events) {
      if (hand) { add({ date, hand: true }, [[hand, hand.reps]]); continue; }
      const found = [];
      let seen = false;
      for (const e of s.exercises) {
        for (const m of core) {
          if (!m.ex.includes(e.ex)) continue;
          seen = true;
          const ok = countsFor(m, e.ex);
          found.push([m, Math.max(0, ...workSets(e).filter(ok).map((x) => x.reps))]);
        }
      }
      if (seen) add({ date, sessionId: s.id, deload: !!s.deload }, found);
    }
    return { steps, best, share: steps[steps.length - 1].share };
  });
}

// Dias de deload, para assinalar nos gráficos: do primeiro treino leve de uma semana até domingo
export function deloadSpans() {
  return cached('deloadSpans', () => {
    const out = [];
    for (const s of [...sessions()].reverse()) {
      const last = out[out.length - 1];
      if (s.deload && (!last || s.date > last.to)) out.push({ from: s.date, to: addDays(weekStart(s.date), 6) });
    }
    return out;
  });
}

// 1RM atual: o melhor das últimas 5 sessões de supino (séries sem RPE contam como falha,
// por isso subestimam; daí usar o máximo e não a média). Pausa longa → desconto de 5%.
export function currentBenchE1RM() {
  return cached('e1rm', calcBenchE1RM);
}

function calcBenchE1RM() {
  const pts = benchCurve();
  if (!pts.length) return 84;
  let v = pts[pts.length - 1].now;
  const lastDate = pts[pts.length - 1].date;
  const gap = daysBetween(lastDate, todayISO());
  if (gap > 21) v *= 0.95;
  else if (gap > 10) v *= 0.975;
  return v;
}

export function bestBenchE1RM() {
  const pts = benchHistory();
  return pts.length ? Math.max(...pts.map((p) => p.e1rm)) : null;
}

// ---------- Dias e rotação ----------
export function dayOrder(place = 'supera') {
  return PLACE_DAYS[place] || PLACE_DAYS.supera;
}

// Próximo treino de um sítio. Supera: alterna A e B; o C (extra) só aparece quando
// o A e o B dessa semana já estão feitos. Estádio: alterna E1 e E2.
// Treinos falhados não se perdem: segue-se sempre do último que fizeste.
export function nextDay(place = 'supera', iso = todayISO()) {
  const core = CORE_DAYS[place] || dayOrder(place);
  const ws = weekStart(iso);
  const week = sessionsBetween(ws, addDays(ws, 6));
  const extra = dayOrder(place).filter((d) => EXTRA_DAYS.includes(d) && !DAYS[d].manual);
  if (extra.length && core.every((d) => week.some((s) => s.day === d))) {
    const doneExtra = extra.filter((d) => week.some((s) => s.day === d));
    const left = extra.filter((d) => !doneExtra.includes(d));
    if (left.length) return left[0];
  }
  const last = sessions().find((s) => core.includes(s.day));
  if (!last) return core[0];
  return core[(core.indexOf(last.day) + 1) % core.length];
}

const isTraining = (p) => p === 'supera' || p === 'estadio';
const otherPlace = (p) => (p === 'supera' ? 'estadio' : 'supera');

// Dias de reposição (sexta, sábado e domingo): servem para o treino em falta ('repor' é o nome antigo)
// 'livre-supera': reposição que só pode ser no Supera (sexta, à hora de almoço; no Estádio não dá jeito)
export const isFlex = (plan) => plan === 'livre' || plan === 'repor' || plan === 'livre-supera';

// Num dia de treino: é o dia do treino em falta (falhado antes, ou que vem da semana passada)?
const isOwedOn = ({ first }, iso) => !!first && first.on === iso && !!(first.missed || first.old);

// Próximos dias (a partir de amanhã): em cada dia de treino, e em cada dia de reposição que vai ser preciso, o treino
// que calha seguindo a rotação. makeup: é o treino em falta. Os dias de reposição sem nada marcado vêm com place null.
export function upcomingPlan(iso = todayISO(), n = 7) {
  const shut = superaShut();
  const ptr = {};
  for (const place of Object.keys(CORE_DAYS)) {
    const core = CORE_DAYS[place];
    const last = sessions().find((s) => core.includes(s.day));
    ptr[place] = last ? (core.indexOf(last.day) + 1) % core.length : 0;
  }
  // O treino marcado para hoje, se ainda está por fazer, conta como feito na conta dos seguintes
  const today = todayISO();
  if (iso === today && !sessionsOn(today).length && !dayNote(today)) {
    const p = weekAhead(weekStart(today), shut).places[today];
    if (p) ptr[p]++;
  }
  const out = [];
  for (let i = 1; i <= n; i++) {
    const d = addDays(iso, i);
    const base = basePlanFor(d);
    const wk = d >= today ? weekAhead(weekStart(d), shut) : null;
    const place = (wk && wk.places[d]) || (isTraining(base) ? planFor(d) : null);
    if (place) {
      const core = CORE_DAYS[place];
      out.push({
        date: d, plan: isTraining(base) ? place : base, place, day: core[ptr[place]++ % core.length],
        makeup: isFlex(base) || (!!wk && isOwedOn(wk, d)), swapped: isTraining(base) && place !== base,
        rain: place === 'estadio' ? rainOn(d) : null,
      });
    } else if (isFlex(base)) {
      out.push({ date: d, plan: base, place: null, day: null });
    }
  }
  return out;
}

// O treino que a app recomenda agora: { kind, date, place, day, makeup (é o treino em falta) }
//   plano     hoje é dia de treino
//   repor     hoje é dia de reposição e há um treino em falta que se pode fazer
//   opcional  hoje é dia de reposição e não falta nada: treino extra (Supera C), se apetecer. O C não junta mais trabalho
//             de barra aos dois treinos do Estádio, o que poupa os cotovelos
//   depois    hoje não (já treinaste, não dá, é descanso, o extra já está feito, ou o que falta só pode ser noutro dia):
//             date diz quando
export function nextWorkout() {
  const today = todayISO();
  const plan = planFor(today);
  if (!sessionsOn(today).length && !dayNote(today)) {
    const wk = weekAhead(weekStart(today), superaShut());
    if (isTraining(plan)) return { kind: 'plano', date: today, place: plan, day: nextDay(plan), makeup: isOwedOn(wk, today) };
    if (isFlex(plan)) {
      const place = wk.places[today];
      if (place) return { kind: 'repor', date: today, place, day: nextDay(place), makeup: true };
      const extra = nextDay('supera');
      if (!wk.missing && isExtraDay(extra)) return { kind: 'opcional', date: today, place: 'supera', day: extra };
    }
  }
  const up = upcomingPlan(today).find((u) => u.place);
  return up ? { kind: 'depois', ...up } : null;
}

export function isExtraDay(day) {
  return EXTRA_DAYS.includes(day);
}

// Plano em vigor num dia: para dias passados usa a cópia das definições guardada nesse dia
// (ou a mais antiga), para o histórico não mudar quando mudas o plano.
export function weekPlanOn(iso = todayISO()) {
  if (iso >= todayISO()) return S().weekPlan || {};
  const snaps = cached('planSnaps', () => list('settingsHistory').filter((r) => r.settings && r.settings.weekPlan).sort((a, b) => byText(a.date, b.date)));
  if (!snaps.length) return S().weekPlan || {};
  return (snaps.findLast((r) => r.date <= iso) || snaps[0]).settings.weekPlan;
}

// O que o plano semanal diz para esse dia, sem trocas
export function basePlanFor(iso = todayISO()) {
  const dow = weekday(iso);
  const plan = weekPlanOn(iso);
  const p = plan[dow] || plan[String(dow)] || 'descanso';
  // 'repor' (antiga reposição opcional) conta como dia de reposição normal: a semana tem 4 treinos
  // e o que faltar repõe-se ao sábado ou ao domingo, conforme der jeito.
  return p === 'repor' ? 'livre' : p;
}

// Onde treinar nesse dia: o plano semanal, com as trocas entre Supera e Estádio (ver weekAhead).
// Num dia que já tem treino, conta o sítio onde treinaste; num dia falhado, o sítio que a app pedia.
export function planFor(iso = todayISO()) {
  return cached(`plan ${iso}`, () => calcPlan(iso));
}

function calcPlan(iso) {
  const base = basePlanFor(iso);
  if (!isTraining(base)) return base;
  const today = todayISO();
  if (iso <= today) {
    const trained = placeTrainedOn(iso);
    if (trained) return trained;
    if (iso < today || dayNote(iso)) return askedOn(iso);
  }
  return weekAhead(weekStart(iso)).places[iso] || base;
}

// ---------- Tempo no Estádio ----------
// Previsão por hora da Open-Meteo (gratuita, sem chave), guardada só neste dispositivo.
// Conta a chuva entre as 17h e as 21h, a hora habitual dos treinos.
const RAIN_HOURS = [17, 21];
const ESTADIO_GEO = { lat: 38.753, lon: -9.163 };

// A previsão que está em vigor: null se não há ou se já tem mais de 36 horas
function forecastNow() {
  const w = local.weather;
  return !w || !w.days || Date.now() - (w.at || 0) > 36 * 3600e3 ? null : w;
}

export function rainOn(iso) {
  return forecastNow()?.days[iso] || null;
}

// Chuva provável à hora do treino: probabilidade de 60% ou mais, ou pelo menos 1 mm previsto
const isRainy = (r) => !!r && (r.p >= 60 || r.mm >= 1);
export const rainLikely = (iso) => isRainy(rainOn(iso));

export async function refreshWeather({ force = false } = {}) {
  if (!force && local.weather && Date.now() - (local.weather.at || 0) < 3 * 3600e3) return false;
  if (typeof fetch !== 'function' || (typeof navigator !== 'undefined' && navigator.onLine === false)) return false;
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${ESTADIO_GEO.lat}&longitude=${ESTADIO_GEO.lon}`
    + '&hourly=precipitation_probability,precipitation&timezone=Europe%2FLisbon&forecast_days=8';
  try {
    const r = await fetch(url);
    if (!r.ok) return false;
    const j = await r.json();
    const h = j.hourly || {};
    const days = {};
    (h.time || []).forEach((t, i) => {
      const hour = Number(t.slice(11, 13));
      if (hour < RAIN_HOURS[0] || hour > RAIN_HOURS[1]) return;
      const iso = t.slice(0, 10);
      const d = days[iso] || (days[iso] = { p: 0, mm: 0 });
      d.p = Math.max(d.p, (h.precipitation_probability || [])[i] || 0);
      d.mm = Math.round((d.mm + ((h.precipitation || [])[i] || 0)) * 10) / 10;
    });
    if (!Object.keys(days).length) return false;
    local.weather = { at: Date.now(), days };
    persistLocal();
    return true;
  } catch (e) {
    return false;
  }
}

// ---------- O que treinar em cada dia da semana ----------
// A semana é uma fila: os treinos obrigatórios, pela ordem do plano (Supera, Estádio, Supera, Estádio).
//  1. O treino em falta vem sempre primeiro: se um dia falha, o dia seguinte pede esse mesmo treino, e não outro
//     (pedido do Pedro, 25/12/2026). Se a semana acaba com um por fazer, a seguinte começa por ele; quantos treinos
//     há em cada semana não muda.
//  2. Só passa outro à frente se nesse dia o que falta não puder ser: chuva provável no Estádio à hora do treino,
//     Supera fechado, sexta (só dá no Supera), ou se ontem já se treinou nesse sítio.
//  3. O que não couber nos dias de treino vai para os dias de reposição (sexta, sábado e domingo).
//  4. No resto, a app só troca dias do Supera com dias do Estádio, mantendo quantos faltam em cada sítio, para não
//     treinar no mesmo sítio dois dias seguidos, fugir à chuva no Estádio e não marcar o Supera fechado. Escolhe a
//     combinação com menos problemas; com empate, fica o plano normal.
const placeOfSession = (s) => (DAYS[s.day] && DAYS[s.day].place) || null;

// Sítio do último treino desse dia (Supera ou Estádio), ou null
export function placeTrainedOn(iso) {
  const [s] = sessionsOn(iso);
  return s ? placeOfSession(s) : null;
}

const isClosed = (place, iso) => { const h = placeHours(place, iso); return !!h && !h.open; };

// Já não dá para ir hoje ao Supera: fecha daqui a menos de 45 minutos. À sexta (só Supera) conta a hora de almoço.
// Olha para as horas, por isso não pode ser usada dentro de uma conta guardada: passa-se a resposta (shut).
const LUNCH_UNTIL = '16:00';
const minutes = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
export function superaShut() {
  const today = todayISO();
  const h = placeHours('supera', today);
  if (!h.open) return true;
  const end = basePlanFor(today) === 'livre-supera' ? Math.min(minutes(h.to), minutes(LUNCH_UNTIL)) : minutes(h.to);
  const t = new Date();
  return t.getHours() * 60 + t.getMinutes() > end - 45;
}

// O plano da semana como estava num dia que já passou, sem o que aconteceu desse dia em diante (com a previsão de chuva
// que houver)
const weekSeenOn = (iso) => cached(`seen ${iso}`, () => calcWeek(weekStart(iso), iso));

// O sítio que a app pediu num dia que ficou sem treino: o que está na nota da falta ou, sem nota, o que a semana pedia
// nesse dia. null se nesse dia não pedia nada
function askedOn(iso) {
  const note = dayNote(iso);
  if (note && isTraining(note.plan)) return note.plan;
  const base = basePlanFor(iso);
  return isTraining(base) || isFlex(base) ? weekSeenOn(iso).places[iso] || null : null;
}

const unlogged = (iso) => (dayNote(iso) || {}).reason === 'nao-registado'; // "treinei mas não registei"

// A fila de uma semana vista do dia from: os treinos obrigatórios que ainda faltam, pela ordem do plano.
// Cada treino feito tira da fila o primeiro desse sítio.
function weekQueue(ws, from) {
  const past = from < todayISO();
  const done = { supera: 0, estadio: 0 };
  const queue = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays(ws, i);
    const base = basePlanFor(d);
    if (isTraining(base)) queue.push({ place: base, date: d });
    if (past && d >= from) continue;
    const ss = sessionsOn(d);
    for (const s of ss) if (placeOfSession(s)) done[placeOfSession(s)]++;
    if (!ss.length && unlogged(d) && isTraining(base)) done[askedOn(d)]++;
  }
  return queue.filter((q) => done[q.place]-- <= 0);
}

// O treino atrasado que passa à frente no dia start (o primeiro que ainda está por fazer), ou null se está tudo em dia.
//   missed  o dia em que foi pedido e falhou; null se nenhum dia falhou e só ficou para trás por os dias terem trocado
//   old     a semana de onde vem, se não é desta; senão ''
function lateOne(ws, start, rest) {
  if (!rest.length) return null;
  const needs = (p) => rest.some((q) => q.place === p);
  const s = sessions().find((x) => x.date < start);
  let last = s ? s.date : null;
  for (const n of list('days')) if (n.reason === 'nao-registado' && n.date < start && (!last || n.date > last)) last = n.date;
  // O primeiro treino pedido e não feito desde o último treino: é esse que a app continua a pedir
  for (let d = [last ? addDays(last, 1) : '', trackingStart()].sort()[1]; d < start; d = addDays(d, 1)) {
    const place = askedOn(d);
    if (place) return needs(place) ? { place, missed: d, old: d < ws ? weekStart(d) : '' } : null;
  }
  // Senão, o que ficou para trás na fila: nesta semana ou, se ainda não há treinos nela, na semana do último treino
  const old = last && weekStart(last) < ws ? weekStart(last) : '';
  const q = (old ? weekQueue(old, addDays(last, 1)) : rest).find((x) => x.date >= trackingStart());
  return q && q.date < start && needs(q.place) ? { place: q.place, missed: null, old } : null;
}

// O plano da semana que começa em ws, visto de hoje:
//   places   dia → sítio, nos dias de treino que faltam e nos dias de reposição que vão ser precisos
//   first    o treino atrasado, que vem primeiro: { place, missed, old (ver lateOne), on: dia em que fica }, ou null
//   missing  quantos treinos obrigatórios ainda faltam nesta semana
//   options  se só sobra um para repor: os dias de reposição em que se pode fazer (os que não têm chuva, se os houver)
//   left     sítios que já não cabem nesta semana (a semana seguinte começa por eles)
// shut: hoje já não dá para ir ao Supera (ver superaShut). Só conta nos dias de reposição.
export function weekAhead(ws = weekStart(todayISO()), shut = false) {
  return cached(`week ${ws}${shut ? ' shut' : ''}`, () => calcWeek(ws, todayISO(), shut));
}

const rainCost = (r) => (isRainy(r) ? 15 : r && r.p >= 40 ? 4 : 0);

function calcWeek(ws, from, shut = false) {
  const today = todayISO();
  const past = from < today; // a ver o que a app pedia num dia que já passou
  const thisWeek = weekStart(from);
  // Semana que vem: conta com o que esta semana ainda tem marcado
  const before = !past && addDays(thisWeek, 7) === ws ? weekAhead(thisWeek, shut) : null;
  const rest = weekQueue(ws, from);
  const open = []; // dias de hoje em diante sem treino nem falta marcada
  for (let i = 0; i < 7; i++) {
    const date = addDays(ws, i);
    const base = basePlanFor(date);
    if (date < from || (!isTraining(base) && !isFlex(base))) continue;
    if (!past && (sessionsOn(date).length || dayNote(date))) continue;
    open.push({ date, base });
  }
  const places = {};
  let late = null;
  if (open.length && !before) late = lateOne(ws, open[0].date, rest);
  else if (before && rest.some((q) => q.place === before.left[0])) {
    late = { place: before.left[0], missed: null, old: thisWeek };
  }
  const trainedBefore = (d) => {
    const y = addDays(d, -1);
    return places[y] || (past && y >= from ? null : placeTrainedOn(y)) || (before && before.places[y]) || null;
  };
  // Não pode mesmo ser nesse dia
  const never = (p, { date, base }) => (p === 'estadio' ? base === 'livre-supera'
    : isClosed(p, date) || (shut && date === today && isFlex(base)));
  const fits = (p, o) => !never(p, o) && !(p === 'estadio' && rainLikely(o.date)) && trainedBefore(o.date) !== p;

  // O treino em falta fica no primeiro dia em que der. Num dia de treino em que não dê, decide-se com o resto da semana
  const slots = open.filter((o) => isTraining(o.base));
  const need = { supera: 0, estadio: 0 };
  for (const q of rest) need[q.place]++;
  let fixed = -1;
  if (late) {
    for (const o of open) {
      const i = slots.indexOf(o);
      if (i < 0 && !slots.some((x) => x.date > o.date)) break; // daqui para a frente só há reposição: ver mais abaixo
      if (fits(late.place, o)) {
        if (i >= 0) fixed = i;
        else { places[o.date] = late.place; need[late.place]--; }
        break;
      }
      if (i >= 0) break;
    }
  }

  // Dias de treino: a combinação com menos problemas
  if (slots.length) {
    const n = slots.length;
    // O que não muda de combinação para combinação calcula-se antes
    const facts = slots.map(({ date }, i) => ({
      prevSlot: i > 0 && slots[i - 1].date === addDays(date, -1), prevPlace: trainedBefore(date), rain: rainCost(rainOn(date)),
      closed: { supera: isClosed('supera', date), estadio: isClosed('estadio', date) },
    }));
    let best = null;
    for (let mask = 0; mask < 1 << n; mask++) {
      const a = slots.map((sl, i) => (mask & (1 << i) ? otherPlace(sl.base) : sl.base));
      if (fixed >= 0 && a[fixed] !== late.place) continue;
      const cnt = { supera: 0, estadio: 0 };
      a.forEach((p) => cnt[p]++);
      let score = 100 * (Math.max(0, need.supera - cnt.supera) + Math.max(0, need.estadio - cnt.estadio));
      a.forEach((p, i) => {
        const f = facts[i];
        if ((f.prevSlot ? a[i - 1] : f.prevPlace) === p) score += 10;
        if (p === 'estadio') score += f.rain;
        if (f.closed[p]) score += 50;
        if (p !== slots[i].base) score += 1;
      });
      if (!best || score < best.score) best = { score, a };
    }
    slots.forEach((sl, i) => { places[sl.date] = best.a[i]; });
  }

  // Dias de reposição: o que sobrou da fila, um por dia, no primeiro dia em que der
  const used = { supera: 0, estadio: 0 };
  for (const p of Object.values(places)) used[p]++;
  const over = rest.filter((q) => used[q.place]-- <= 0).map((q) => q.place);
  const flex = open.filter((o) => isFlex(o.base) && !places[o.date]);
  let options = [];
  if (over.length && flex.length) {
    const lead = late && over.includes(late.place) && !Object.values(places).includes(late.place) ? late.place : over[0];
    const have = { supera: over.filter((p) => p === 'supera').length, estadio: over.filter((p) => p === 'estadio').length };
    let best = null;
    const got = {};
    const walk = (i, cost) => {
      if (best && cost >= best.cost) return;
      if (i === flex.length) {
        const total = cost + 100 * (have.supera + have.estadio);
        if (!best || total < best.cost) best = { cost: total, got: { ...got } };
        return;
      }
      const o = flex[i];
      const empty = !Object.keys(got).length;
      for (const p of [lead, otherPlace(lead)]) {
        if (have[p] <= 0 || never(p, o)) continue;
        const prev = got[addDays(o.date, -1)] || trainedBefore(o.date);
        const jump = empty && p !== lead && fits(lead, o) ? 8 : 0; // passar à frente do que falta primeiro
        got[o.date] = p;
        have[p]--;
        walk(i + 1, cost + i + (prev === p ? 10 : 0) + (p === 'estadio' ? rainCost(rainOn(o.date)) : 0) + jump);
        have[p]++;
        delete got[o.date];
      }
      walk(i + 1, cost);
    };
    walk(0, 0);
    Object.assign(places, best.got);
    if (over.length === 1) {
      const can = flex.filter((o) => !never(over[0], o));
      const dry = can.filter((o) => over[0] === 'supera' || !rainLikely(o.date));
      options = (dry.length ? dry : can).map((o) => o.date);
    }
    for (const p of Object.values(best.got)) over.splice(over.indexOf(p), 1);
  }
  const first = late ? { ...late, on: Object.keys(places).sort().find((d) => places[d] === late.place) || null } : null;
  return { places, first, missing: rest.length, options, left: over };
}

// Porque é que um treino não fica num dia: { kind } ou null, se pode ser
//   sexta (só Supera), chuva (p, mm), fechado, tarde (to: hora a que fecha), almoco (à sexta só dá à hora de almoço, que já
//   passou), seguido (ontem já foi nesse sítio)
export function whyNot(place, iso = todayISO()) {
  const h = placeHours(place, iso);
  const r = rainOn(iso);
  if (place === 'estadio' && basePlanFor(iso) === 'livre-supera') return { kind: 'sexta' };
  if (place === 'estadio' && r && r.p >= 40) return { kind: 'chuva', p: r.p, mm: r.mm };
  if (h && !h.open) return { kind: 'fechado' };
  if (place === 'supera' && iso === todayISO() && superaShut()) {
    return basePlanFor(iso) === 'livre-supera' && minutes(h.to) > minutes(LUNCH_UNTIL) ? { kind: 'almoco' } : { kind: 'tarde', to: h.to };
  }
  if (placeTrainedOn(addDays(iso, -1)) === place) return { kind: 'seguido' };
  return null;
}

// Porque é que o dia mudou de sítio (para o ecrã Hoje): null se não mudou
export function planChange(iso = todayISO()) {
  const base = basePlanFor(iso);
  const plan = planFor(iso);
  if (plan === base || !isTraining(base)) return null;
  const ws = weekStart(iso);
  const wk = weekAhead(ws);
  const reasons = [];
  if (isOwedOn(wk, iso)) reasons.push({ kind: 'falta', ...wk.first });
  const prev = placeTrainedOn(addDays(iso, -1)) || (addDays(iso, -1) >= todayISO() ? planFor(addDays(iso, -1)) : null);
  if (prev === base) reasons.push({ kind: 'seguido', place: base });
  const r = rainOn(iso);
  if (base === 'estadio' && r && r.p >= 40) reasons.push({ kind: 'chuva', p: r.p, mm: r.mm });
  if (isClosed(base, iso)) reasons.push({ kind: 'fechado', place: base });
  // Nada de hoje o explica: a troca é para fugir à chuva de outro dia desta semana
  for (let d = addDays(iso, 1); !reasons.length && d <= addDays(ws, 6); d = addDays(d, 1)) {
    const w = rainOn(d);
    if (basePlanFor(d) === 'estadio' && wk.places[d] !== 'estadio' && w && (w.p >= 40 || isRainy(w))) reasons.push({ kind: 'chuva', p: w.p, mm: w.mm, date: d });
  }
  let movedTo = null;
  for (let d = addDays(iso, 1); d <= addDays(ws, 6); d = addDays(d, 1)) {
    if (basePlanFor(d) !== base && wk.places[d] === base) { movedTo = d; break; }
  }
  return { base, plan, reasons, movedTo };
}

function planCounts(plan) {
  const c = { supera: 0, estadio: 0 };
  for (const v of Object.values(plan || {})) if (c[v] !== undefined) c[v]++;
  return c;
}

// Treinos obrigatórios por semana (dias de Supera e de Estádio no plano)
export function weekTarget(iso = todayISO()) {
  const c = planCounts(weekPlanOn(iso));
  return c.supera + c.estadio;
}

// Primeiro dia que conta para faltas (dia em que configuraste a app)
export function trackingStart() {
  const b = S().baseline || {};
  const all = sessions();
  const first = all.length ? all[all.length - 1].date : null;
  return [b.date, first].filter(Boolean).sort()[0] || todayISO();
}

export function dayNote(iso) {
  return get('days', iso);
}

export function reasonLabel(v) {
  const r = MISS_REASONS.find((x) => x.value === v);
  return r ? r.label : v === 'nao-registado' ? 'Treinou sem registar' : v === 'sem-motivo' ? 'Sem motivo registado' : v || '';
}

// Estado de uma semana (segunda a domingo). Contam os treinos registados e os dias marcados como "treinei mas não registei".
//   done   treinos obrigatórios feitos: em cada sítio, até aos que o plano pede (um Supera a mais não tapa a falta de um Estádio)
//   extra  os outros
//   missed dias de treino que passaram e não foram repostos nessa semana (os que foram têm o estado 'reposto')
export function weekStatus(iso = todayISO()) {
  return cached(`status ${iso}`, () => calcStatus(iso));
}

function calcStatus(iso) {
  const ws = weekStart(iso);
  const we = addDays(ws, 6);
  const today = todayISO();
  const plan = weekPlanOn(iso);
  const planned = planCounts(plan);
  const target = planned.supera + planned.estadio;
  const ss = sessionsBetween(ws, we);
  const byPlace = { supera: 0, estadio: 0 };
  for (const s of ss) {
    const pl = DAYS[s.day] && DAYS[s.day].place;
    if (pl) byPlace[pl]++;
  }
  const days = [];
  let unlogged = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(ws, i);
    const p = planFor(d);
    const daySessions = sessionsOn(d);
    const note = dayNote(d);
    let status;
    if (daySessions.length) status = p === 'supera' || p === 'estadio' ? 'feito' : 'extra';
    else if (note && note.reason === 'nao-registado') { status = 'feito'; unlogged++; if (byPlace[p] !== undefined) byPlace[p]++; }
    else if (p === 'supera' || p === 'estadio') {
      if (d < trackingStart()) status = 'antes';
      else if (d < today || (d === today && note && note.skip)) status = 'falhado';
      else status = 'por-fazer';
    } else status = d < today ? 'livre' : 'por-fazer';
    days.push({ date: d, plan: p, status, sessions: daySessions.map((s) => s.id), note: note || null });
  }
  const done = Math.min(byPlace.supera, planned.supera) + Math.min(byPlace.estadio, planned.estadio);
  const deficit = { supera: Math.max(0, planned.supera - byPlace.supera), estadio: Math.max(0, planned.estadio - byPlace.estadio) };
  // Um treino que não se fez no seu dia só falhou se não foi reposto na mesma semana: com 4 de 4 não há falhados
  const skipped = days.filter((d) => d.status === 'falhado');
  const ahead = days.filter((d) => d.status === 'por-fazer' && isTraining(d.plan)).length;
  const lost = Math.max(0, Math.min(skipped.length, target - done - ahead));
  // Os que ficam por fazer são os do sítio que está em falta e, desses, os últimos (repõe-se primeiro o mais antigo)
  const missed = [...skipped].reverse().sort((a, b) => (deficit[b.plan] > 0) - (deficit[a.plan] > 0)).slice(0, lost).sort((a, b) => byText(a.date, b.date));
  for (const d of skipped) if (!missed.includes(d)) d.status = 'reposto';
  return { week: ws, plan, planned, target, done, byPlace, deficit, missed, days, extra: ss.length + unlogged - done };
}

// Dias de treino que passaram sem registo nem motivo (para a app perguntar o que aconteceu)
export function missedDays(iso = todayISO()) {
  const from = [addDays(iso, -13), trackingStart()].sort()[1];
  const out = [];
  for (let d = addDays(iso, -1); d >= from; d = addDays(d, -1)) {
    const p = planFor(d);
    if (p !== 'supera' && p !== 'estadio') continue;
    if (sessionsOn(d).length || dayNote(d)) continue;
    if (weekStatus(d).days.find((x) => x.date === d).status === 'reposto') continue;
    out.push({ date: d, plan: p });
  }
  return out;
}

export function daysSinceLastSession(iso = todayISO()) {
  const ss = sessions();
  return ss.length ? daysBetween(ss[0].date, iso) : null;
}

// Contexto guardado com cada treino: o que a app sugeria, como estava a semana, etc.
export function sessionContext({ day, place, suggestedDay, suggestedPlace } = {}) {
  const iso = todayISO();
  const w = weekStatus(iso);
  const plan = planFor(iso);
  const { first } = weekAhead(w.week);
  const bws = bodyweightEntries();
  return {
    plan,
    place,
    suggestedPlace,
    suggestedDay,
    chosenByHand: day !== suggestedDay || place !== suggestedPlace,
    weekDoneBefore: w.done + w.extra,
    weekTarget: w.target,
    // Reposição: o treino que faz é um dos que faltam. Extra: fora dos dias de treino, e desse sítio já não falta nenhum
    makeup: w.deficit[place] > 0 && (!isTraining(plan) || !!(first && first.place === place && (first.missed || first.old))),
    extra: !isTraining(plan) && !w.deficit[place],
    daysSinceLast: daysSinceLastSession(iso),
    sleepOk: sleepOk(get('habits', iso)),
    sleepBand: sleepBand(get('habits', iso)),
    sleepHours: (get('habits', iso) || {}).sleep ?? null,
    bodyweight: bws.length ? bws[bws.length - 1].kg : null,
    benchE1rm: Math.round(currentBenchE1RM() * 10) / 10,
    muStage: muStage(),
    deloadWeek: isDeloadWeek(iso),
    appVersion: APP_VERSION,
    tzOffset: new Date().getTimezoneOffset(),
    weekday: new Date().getDay(),
  };
}

// Cumprimento do plano nas últimas semanas
export function adherence(weeks = 8, iso = todayISO()) {
  const start = trackingStart();
  const out = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const d = addDays(weekStart(iso), -7 * i);
    if (addDays(d, 6) < start) continue;
    const w = weekStatus(d);
    // Semana em que começaste a usar a app depois dos dias de treino: não conta
    if (!w.done && !w.extra && !w.days.some((x) => (x.plan === 'supera' || x.plan === 'estadio') && x.status !== 'antes')) continue;
    out.push(w);
  }
  // Falhados a sério: só de semanas que já acabaram (nesta ainda se podem repor)
  const missed = out.filter((w) => w.week < weekStart(iso)).flatMap((w) => w.missed);
  const reasons = {};
  for (const { note } of missed) if (note && note.reason) reasons[note.reason] = (reasons[note.reason] || 0) + 1;
  return { weeks: out, missed: missed.length, reasons };
}

// Horário de um sítio num dia: { open: bool, from, to }
// Feriados nacionais em Portugal (fixos e móveis, a partir da Páscoa)
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

const FIXED_HOLIDAYS = {
  '01-01': 'Ano Novo', '04-25': 'Dia da Liberdade', '05-01': 'Dia do Trabalhador', '06-10': 'Dia de Portugal',
  '08-15': 'Assunção de Nossa Senhora', '10-05': 'Implantação da República', '11-01': 'Dia de Todos os Santos',
  '12-01': 'Restauração da Independência', '12-08': 'Imaculada Conceição', '12-25': 'Natal',
};
const movingHolidays = new Map(); // ano → feriados que dependem da Páscoa

export function holidayName(iso) {
  const fixed = FIXED_HOLIDAYS[iso.slice(5)];
  if (fixed) return fixed;
  const y = iso.slice(0, 4);
  let m = movingHolidays.get(y);
  if (!m) {
    const e = easter(Number(y));
    m = { [addDays(e, -2)]: 'Sexta-feira Santa', [e]: 'Páscoa', [addDays(e, 60)]: 'Corpo de Deus' };
    movingHolidays.set(y, m);
  }
  return m[iso] || null;
}

export function placeHours(place, iso = todayISO()) {
  const p = PLACES[place];
  if (!p) return null;
  if (p.always) return { open: true, always: true };
  const holiday = holidayName(iso);
  const dow = holiday && p.holidaysAsSunday ? 0 : weekday(iso);
  const h = p.hours[dow];
  return h ? { open: true, from: h[0], to: h[1], holiday } : { open: false, holiday };
}

export function dayTitle(day) {
  const t = DAYS[day];
  return t ? `${t.label}: ${t.title}` : 'Treino livre';
}

export function slotEx(slot) {
  const o = get('overrides', slot.id);
  return (o && o.ex) || slot.ex;
}

// Última entrada para um slot+exercício (ignora sessões de deload se pedido)
function lastEntries(slotId, exId) {
  return cached(`last ${slotId} ${exId}`, () => {
    const out = [];
    for (const { session, entry, sets } of entriesOf(exId)) {
      // otherMachine: feito noutro ginásio ou noutra máquina, com pesos que não se comparam; não conta para a progressão
      if (session.deload || entry.slotId !== slotId || entry.otherMachine || !sets.length) continue;
      if (out.length && out[out.length - 1].session === session) continue; // só o primeiro de cada treino
      out.push({ session, entry });
    }
    return out;
  });
}

export function lastForExercise(exId) {
  const hit = entriesOf(exId).find(({ entry, sets }) => !entry.otherMachine && sets.length);
  return hit ? { session: hit.session, entry: hit.entry } : null;
}

function modeWeight(sets) {
  const counts = new Map();
  for (const s of sets) {
    const w = s.w ?? 0;
    counts.set(w, (counts.get(w) || 0) + 1);
  }
  let best = null; let bestC = -1;
  for (const [w, c] of counts) {
    if (c > bestC || (c === bestC && w > best)) { best = w; bestC = c; }
  }
  return best;
}

// ---------- Marcos e fase do muscle-up ----------
// Bandas elásticas do Pedro (da mais leve para a mais forte)
export function bandList() {
  const b = S().bands;
  return (Array.isArray(b) && b.length ? b : []).slice().sort((x, y) => (x.kg || 0) - (y.kg || 0));
}

// Que séries de um exercício contam para um marco
const countsFor = (m, ex) => (set) => {
  // Séries com banda não contam para os marcos (excepto nos exercícios que são com banda)
  if (set.band && EX[ex] && EX[ex].kind !== 'band') return false;
  // Marcos que exigem controlo (ex.: negatives): séries à falha não contam
  return !(m.maxRpe && (set.rpe || 0) > m.maxRpe);
};

export function milestoneMap() {
  return cached('milestones', calcMilestones);
}

function calcMilestones() {
  const out = {};
  for (const m of MILESTONES) {
    let achieved = false; let date = null; let how = null;
    if (m.baseline && m.id === 'pull10' && (S().baseline.pullups || 0) >= m.reps) {
      achieved = true; date = S().baseline.date; how = 'ponto de partida';
    }
    if (!achieved) {
      const counts = (ex) => {
        const ok = countsFor(m, ex);
        return (set) => ok(set) && set.reps >= m.reps;
      };
      // A primeira vez que aconteceu, em qualquer dos exercícios do marco
      for (const ex of m.ex) {
        const first = entriesOf(ex).findLast(({ sets }) => sets.some(counts(ex)));
        if (first && (!achieved || first.session.date < date)) { achieved = true; date = first.session.date; how = 'registo'; }
      }
    }
    const manual = get('milestones', m.id);
    if (!achieved && manual && manual.achieved) { achieved = true; date = manual.date; how = 'marcado à mão'; }
    out[m.id] = { ...m, achieved, date, how };
  }
  return out;
}

export function muStage() {
  if (S().muStage) return S().muStage;
  const m = milestoneMap();
  if (m.mu1.achieved) return 4;
  // 15/12: sem elástico nas tentativas, as negatives controladas contam no lugar dos band-assisted muscle-ups
  if (m.waist3.achieved && (m.band3.achieved || m.neg3.achieved)) return 3;
  // Para passar da fase 1 chega puxar acima do peito (5 chest-to-bar) e 8 dips
  if (m.c2b5.achieved && m.sbd8.achieved) return 2;
  return 1;
}

// ---------- Deload ----------
export function programStart() {
  const ss = sessions();
  return ss.length ? ss[ss.length - 1].date : todayISO();
}

export function isDeloadWeek(iso = todayISO()) {
  const r = get('deloadWeeks', weekStart(iso));
  return !!(r && r.on);
}

function weeklyBenchMax() {
  return cached('weeklyMax', calcWeeklyMax);
}

function calcWeeklyMax() {
  const map = new Map();
  for (const p of benchHistory()) {
    if (p.baseline || p.deload) continue;
    const wk = weekStart(p.date);
    map.set(wk, Math.max(map.get(wk) || 0, p.e1rm));
  }
  return [...map.entries()].sort((a, b) => byText(a[0], b[0]));
}

export function deloadSuggestion() {
  const today = todayISO();
  if (isDeloadWeek(today)) return null;
  const ss = sessions();
  if (ss.length < 6) return null;
  const thisWeek = weekStart(today);
  const deloads = list('deloadWeeks').filter((d) => d.on).map((d) => d.week).sort();
  const lastDeload = deloads.length ? deloads[deloads.length - 1] : null;
  const from = lastDeload ? addDays(lastDeload, 7) : weekStart(programStart());
  // Conta as semanas seguidas com treino a sério (2 ou mais). Uma semana com 0 ou 1 treino
  // (por faltas, férias ou doença) já serve de descanso e recomeça a contagem.
  let weeksTrained = 0;
  for (let wk = from; wk <= thisWeek; wk = addDays(wk, 7)) {
    const n = sessionsBetween(wk, addDays(wk, 6)).length;
    if (wk < thisWeek && n <= 1) weeksTrained = 0;
    else weeksTrained++;
  }
  if (weeksTrained >= S().deloadEvery) {
    return { reason: `Esta é a semana ${weeksTrained} seguida de treino. Uma semana mais leve agora ajuda-te a recuperar e a voltar mais forte.` };
  }
  const wk = weeklyBenchMax().filter(([w]) => w < thisWeek);
  if (wk.length >= 6) {
    const last3 = Math.max(...wk.slice(-3).map((x) => x[1]));
    const prev3 = Math.max(...wk.slice(-6, -3).map((x) => x[1]));
    if (last3 <= prev3 + 0.5) {
      return { reason: 'O teu 1RM estimado no bench press não sobe há 3 semanas. Uma semana de deload costuma desbloquear.' };
    }
  }
  return null;
}

// ---------- Prescrições ----------
function setObj(kind, w, reps, extra = {}) {
  return { kind, w, reps, rpe: null, done: false, ...extra };
}

// heavy: single a ~85%; 'top': também um single a ~90% antes da série principal, para testar a montagem com peso a sério
export function warmups(exId, W, heavy) {
  const bar = S().bar;
  const out = [];
  if (!W || W < bar + 10) return out;
  const add = (w, reps) => {
    let x = roundW(exId, w);
    if (x < bar) x = bar;
    if (x >= W - 0.01) return;
    if (out.length && out[out.length - 1].w >= x) return;
    out.push(setObj('warm', x, reps));
  };
  add(bar, 10);
  add(W * 0.5, 5);
  add(W * 0.7, 3);
  if (heavy) add(W * 0.85, 1);
  if (heavy === 'top') add(W * 0.9, 1);
  return out;
}

function deloadSets(n) {
  return Math.max(2, Math.round(n * 0.6));
}

export function backoffWeight(slot, exId, topSet) {
  const E = topSet && topSet.done && topSet.reps > 0
    ? e1rm(topSet.w, topSet.reps, topSet.rpe ?? slot.topRPE + 0.5)
    : currentBenchE1RM();
  return roundW(exId, E * pct(slot.backReps, slot.backRPE));
}

function buildTopBackoff(slot, exId, deload) {
  const E = currentBenchE1RM();
  const inc = incFor(exId);
  let top = roundW(exId, E * pct(slot.topReps, slot.topRPE));
  let note = `Série principal de ${slot.topReps} reps a RPE ${slot.topRPE}. As séries seguintes ajustam-se ao que fizeres nela.`;
  const hist = lastEntries(slot.id, exId);
  if (!deload && heavyBenchYesterday()) {
    const w = roundW(exId, backoffWeight(slot, exId, null) * 0.9);
    const sets = Array.from({ length: slot.backSets }, () => setObj('back', w, slot.backReps, { tReps: `${slot.backReps}`, tRPE: 7 }));
    return { sets: [...warmups(exId, w, false), ...sets], note: `Ontem fizeste supino pesado: hoje sem série principal, só ${slot.backSets} séries de ${slot.backReps} a ${fmtNum(w)} kg, leves (RPE 7). A série principal volta no próximo Supera A.`, target: `${slot.backSets}×${slot.backReps} leve` };
  }
  if (!deload && benchTargetDue(slot)) return buildBenchTarget(slot, exId);
  if (!deload && benchNextTopDue(slot)) return buildBenchNextTop(slot, exId, BENCH_NEXT_TOP);
  const bt = BENCH_TARGET && slot.id === BENCH_TARGET.slot ? BENCH_TARGET : null;
  // Objetivo dos 80 × 3 já cumprido: não volta a aparecer na nota
  if (bt && !benchTargetDone()) note += ` Objetivo: ${fmtNum(bt.w)} kg × ${bt.reps}. Quando fizeres ${fmtNum(bt.triggerW)} kg × ${slot.topReps} com RPE ${fmtNum(bt.triggerRpe)} ou menos, o Supera A seguinte é o dia dos ${fmtNum(bt.w)} × ${bt.reps}.`;
  {
    // A última série principal: normalmente a do último Supera A, mas pode ter havido um sem ela (o pulso, ou supino pesado na véspera)
    const t = hist.flatMap((h) => workSets(h.entry)).find((s) => s.kind === 'top');
    if (t) {
      const r = t.rpe ?? 9;
      let cap = t.w + (r <= 7 ? 2 * inc : inc);
      if (t.reps < slot.topReps || r >= 9.5) cap = t.w;
      if (top > cap) top = cap;
      // Fizeste as reps no RPE pedido ou abaixo: sobe sempre (a conta pelo 1RM sozinha deixava-te no mesmo peso)
      if (!t.target && t.reps >= slot.topReps && r <= slot.topRPE) {
        const up = roundW(exId, t.w + (r <= 7 ? 2 * inc : inc));
        if (top < up) {
          top = up;
          note = `Da última vez fizeste ${fmtNum(t.w)} kg × ${t.reps} com RPE ${fmtNum(r)}: hoje sobe para ${fmtNum(top)} kg. ${note}`;
        }
      }
      if (t.target && bt) {
        if (top > bt.triggerW) top = roundW(exId, bt.triggerW);
        note = t.reps >= bt.reps
          ? `Da última vez fizeste os ${fmtNum(bt.w)} kg × ${t.reps}. Série principal de ${slot.topReps} reps a RPE ${slot.topRPE}; as séries seguintes ajustam-se ao que fizeres nela.`
          : `Da última vez tentaste os ${fmtNum(bt.w)} kg × ${bt.reps} e saíram ${t.reps}. Série principal de ${slot.topReps} reps a RPE ${slot.topRPE}: quando fizeres ${fmtNum(bt.triggerW)} × ${slot.topReps} com RPE ${fmtNum(bt.triggerRpe)} ou menos, tentas outra vez.`;
      } else if (Number(t.tReps) < slot.topReps) note = `Da última vez a série principal foi ${fmtNum(t.w)} kg × ${t.reps}. Hoje voltas às séries de ${slot.topReps}. ${note}`; // tentativa combinada, com menos reps
      else if (t.reps < slot.topReps && r >= 9.5) note = `Da última vez a série principal custou muito: repete ${fmtNum(top)} kg com boa técnica.`;
      else if (t.reps >= slot.topReps && r > slot.topRPE && Math.abs(top - t.w) < 0.01) note = `Da última vez fizeste ${fmtNum(t.w)} kg × ${t.reps} com RPE ${fmtNum(r)}: hoje repetes o peso e o objetivo é sair mais fácil, a RPE ${slot.topRPE}. ${note}`;
    }
  }
  const back = backoffWeight(slot, exId, null);
  const prevTop = cached(`tops ${slot.id}`, () => sessions().filter((s) => !s.deload && s.exercises.some((e) => e.slotId === slot.id && workSets(e).some((x) => x.kind === 'top'))).length);
  if (!deload && prevTop % 4 === 0) note += ' Filma a série principal de lado para rever a técnica.';
  let sets;
  if (deload) {
    sets = Array.from({ length: deloadSets(slot.backSets + 1) }, () => setObj('work', roundW(exId, back * 0.9), slot.backReps, { tReps: `${slot.backReps}` }));
    note = 'Semana de deload: sem série principal e com menos peso.';
  } else {
    sets = [
      setObj('top', top, slot.topReps, { tReps: `${slot.topReps}`, tRPE: slot.topRPE }),
      ...Array.from({ length: slot.backSets }, () => setObj('back', back, slot.backReps, { tReps: `${slot.backReps}`, tRPE: slot.backRPE, auto: true })),
    ];
  }
  const firstW = sets[0].w;
  return { sets: [...warmups(exId, firstW, deload ? false : 'top'), ...sets], note, target: deload ? `${sets.length}×${slot.backReps}` : `1×${slot.topReps} @ RPE ${slot.topRPE} + ${slot.backSets}×${slot.backReps}` };
}

// Tentativa combinada (BENCH_NEXT_TOP): é a série principal do primeiro Supera A entre from e until, enquanto não estiver feita.
// Se nesse dia o pulso a travou (a pergunta a seguir ao último aquecimento: entry.wrist === 'stop'), passa para o treino seguinte
// com bench press, seja o A ou o B
const nextTopState = () => cached('nextTopState', () => {
  const o = BENCH_NEXT_TOP;
  const tries = sessions().filter((s) => s.date >= o.from).flatMap((s) => [...s.exercises, ...(s.skippedExercises || [])]).filter((e) => e.slotId === o.slot);
  if (tries.some((e) => workSets(e).some((x) => x.kind === 'top'))) return 'feita';
  return tries.some((e) => e.wrist === 'stop') ? 'adiada' : 'por fazer';
});
export function benchNextTopDue(slot, iso = planToday()) {
  const o = BENCH_NEXT_TOP;
  if (!o || iso < o.from || iso > o.until) return false;
  return slot.id === o.slot ? nextTopState() !== 'feita' : nextTopState() === 'adiada';
}

function buildBenchNextTop(slot, exId, o) {
  const back = backoffWeight(slot, exId, null);
  // Aquecimento até ao peso de controlo: é ele que decide se a série principal vai com o peso combinado
  const warm = [];
  for (const [w, r] of [[S().bar, 10], [40, 5], [55, 3], [Math.max(65, o.check - 10), 1], [o.check, 1]]) {
    const x = roundW(exId, w);
    if (x < o.w && (!warm.length || x > warm[warm.length - 1].w)) warm.push(setObj('warm', x, r));
  }
  const sets = [
    setObj('top', o.w, o.reps, { tReps: `${o.reps}`, tRPE: o.rpe }),
    ...Array.from({ length: slot.backSets }, () => setObj('back', back, slot.backReps, { tReps: `${slot.backReps}`, tRPE: slot.backRPE, auto: true })),
  ];
  const note = `Hoje a série principal é ${fmtNum(o.w)} kg × ${o.reps}, perto do máximo (RPE ${fmtNum(o.rpe)}), com alguém a ajudar (spotter). `
    + (o.wrist ? 'Põe as fitas nos pulsos já nos últimos aquecimentos e a barra na base da palma, por cima do antebraço. ' : '')
    + `O último aquecimento, ${fmtNum(o.check)} kg × 1, decide: se subir rápido${o.wrist ? ' e o pulso estiver bem' : ''}, vais aos ${fmtNum(o.w)} kg; se sair pesado, a série principal passa a ${fmtNum(o.fallback)} kg. `
    + (o.reps > 1 ? `Se a 2.ª rep sair muito lenta, para aí: ${fmtNum(o.w)} × 2 também conta. ` : `É uma rep só: monta-te com calma, desce controlado e empurra com tudo. Se a barra parar, o spotter ajuda. `)
    + (slot.backSets ? `Descansa 4 a 5 minutos antes das ${slot.backSets} séries de ${slot.backReps}, que se ajustam ao que fizeres na principal. ` : '')
    + `Filma a série principal de lado, à altura do banco.${o.music ? ` Música para esta série: ${o.music}.` : ''}`;
  return { sets: [...warm, ...sets], note, target: attemptTarget(o, slot.backSets ? `${slot.backSets}×${slot.backReps}` : ''), attempt: { w: o.w, reps: o.reps, rpe: o.rpe, check: o.check, wrist: o.wrist, until: o.until } };
}
const attemptTarget = (a, rest) => [`1×${a.reps} a ${fmtNum(a.w)} kg`, rest].filter(Boolean).join(' + ');

// A tentativa que o pulso travou, no treino seguinte com bench press: vem antes das séries de volume, com o seu aquecimento
function addMovedAttempt(exercises) {
  const i = exercises.findIndex((e) => e.ex === 'bench' && e.slotId !== BENCH_NEXT_TOP?.slot && benchNextTopDue(slotById(e.slotId)));
  if (i < 0) return exercises;
  const [first] = buildEntry({ ...slotById(BENCH_NEXT_TOP.slot), backSets: 0 }, false);
  if (!first.attempt) return exercises;
  const { min, max } = slotById(exercises[i].slotId);
  const volume = { ...exercises[i], sets: exercises[i].sets.filter((x) => x.kind !== 'warm'), note: `Se fizeres os ${fmtNum(first.attempt.w)} kg antes, é normal saírem menos reps aqui: entre ${min} e ${max} está bem. ${exercises[i].note}` };
  return [...exercises.slice(0, i), first, volume, ...exercises.slice(i + 1)];
}

// Resposta à pergunta do pulso: com 'stop' a série pesada sai do treino de hoje; com 'ok' volta a entrar
export function answerWrist(entry, answer) {
  const a = entry.attempt;
  entry.wrist = answer;
  const rest = entry.target.replace(attemptTarget(a), '').replace(/^ \+ /, '');
  if (answer === 'stop') {
    entry.sets = entry.sets.filter((x) => x.kind !== 'top' || x.done);
    entry.target = rest;
  } else {
    entry.target = attemptTarget(a, rest);
    if (!entry.sets.some((x) => x.kind === 'top')) entry.sets.splice(entry.sets.findLastIndex((x) => x.kind === 'warm') + 1, 0, setObj('top', a.w, a.reps, { tReps: `${a.reps}`, tRPE: a.rpe }));
  }
}

// Para que dia passa a tentativa: o próximo Supera A ou B, se for até ao dia combinado
export function attemptMovesTo(attempt, iso) {
  const u = upcomingPlan(iso, 7).find((x) => x.place === 'supera' && x.date <= attempt.until);
  return u ? u.date : null;
}

// Dia dos 80 × 3 (BENCH_TARGET): a série principal do último Supera A chegou ao gatilho e ainda não houve tentativa depois disso
export function benchTargetDue(slot) {
  const bt = BENCH_TARGET;
  if (!bt || slot.id !== bt.slot) return false;
  const hist = lastEntries(slot.id, slot.ex);
  // Objetivo já cumprido (em qualquer treino de supino): não volta a marcar o dia
  if (benchTargetDone()) return false;
  for (const h of hist) {
    if ((h.entry.sets || []).some((s) => s.target && s.done)) return false; // já houve tentativa depois do último gatilho
    const top = workSets(h.entry).find((s) => s.kind === 'top');
    if (!top) continue;
    return (top.w || 0) >= bt.triggerW - 0.01 && (top.reps || 0) >= slot.topReps && top.rpe !== null && top.rpe !== undefined && top.rpe <= bt.triggerRpe;
  }
  return false;
}

export function benchTargetDone() {
  const bt = BENCH_TARGET;
  return !!bt && cached('targetDone', () => entriesOf('bench').some(({ sets }) => sets.some((s) => (s.w || 0) >= bt.w - 0.01 && (s.reps || 0) >= bt.reps)));
}

// Supino pesado ontem (por exemplo, um teste ao domingo): o Supera A de hoje fica leve
function heavyBenchYesterday() {
  const y = addDays(planToday(), -1);
  return sessionsOn(y).some((x) => x.exercises.some((e) => e.ex === 'bench' && workSets(e).some((s) => (s.rpe || 0) >= 8)));
}

// Teste de supino: séries de 3 a subir de peso, decididas pelo RPE, até RPE 9
function buildRmTest(slot, exId) {
  const E1 = currentBenchE1RM();
  const r = slot.reps || 3;
  const ws = [0.8, 0.865].map((p) => roundW(exId, E1 * p));
  const top = ws[1];
  const more = [top + 2.5, top + 5, top + 7.5].map((w) => roundW(exId, w));
  const sets = [
    ...warmups(exId, ws[0], true),
    ...[...ws, ...more].map((w, i) => setObj('work', w, r, { tReps: `${r}`, tRPE: 9, test: true, opt: i >= 2 })),
  ];
  const bt = BENCH_TARGET;
  const note = `Teste: séries de ${r}, a subir de peso conforme o RPE, com 3 a 4 minutos de descanso. Pede a alguém que te ajude (spotter). Depois de cada série marca o RPE e decide a seguinte: RPE 7 ou menos, sobe 5 kg; 7,5 ou 8, sobe 2,5 kg; 8,5 ou mais, o teste acabou aí.${bt ? ` A única exceção: se fizeres ${fmtNum(bt.w - 2.5)} kg × ${r} com RPE 8,5, ainda tentas os ${fmtNum(bt.w)} × ${r}.` : ''} As séries 3 a 5 já têm pesos sugeridos (+2,5 kg de cada vez): muda o peso se o RPE mandar subir 5, e as que não fizeres ficam por marcar. Se algum cotovelo doer acima de 2 em 10, para.`;
  return { sets, note, target: `séries de ${r} até RPE 9` };
}

function buildBenchTarget(slot, exId) {
  const bt = BENCH_TARGET;
  const back = backoffWeight(slot, exId, null);
  const sets = [
    ...warmups(exId, bt.w, 'top'),
    setObj('top', bt.w, bt.reps, { tReps: `${bt.reps}`, tRPE: bt.rpe, target: true }),
    ...Array.from({ length: slot.backSets }, () => setObj('back', back, slot.backReps, { tReps: `${slot.backReps}`, tRPE: slot.backRPE, auto: true })),
  ];
  const note = `Hoje é o dia dos ${fmtNum(bt.w)} kg × ${bt.reps}: fizeste ${fmtNum(bt.triggerW)} × ${slot.topReps} com RPE ${fmtNum(bt.triggerRpe)} ou menos, por isso estás pronto. Pede a alguém que te ajude (spotter) antes de começares. Se algum cotovelo doer no aquecimento, faz antes ${fmtNum(bt.triggerW)} × ${slot.topReps} e os ${fmtNum(bt.w)} ficam para o Supera A seguinte. Tentas uma vez: escreve as reps que saíram e o RPE, e depois faz as ${slot.backSets} séries de ${slot.backReps}.`;
  return { sets, note, target: `1×${bt.reps} a ${fmtNum(bt.w)} kg + ${slot.backSets}×${slot.backReps}` };
}

function buildDouble(slot, exId, deload) {
  const info = exInfo(exId);
  const inc = incFor(exId);
  let hist = slot.id.startsWith('X_') ? extraHistory(slot) : lastEntries(slot.id, exId);
  // O mesmo exercício no outro dia (A/B), com a mesma gama de reps, conta se for mais recente
  // (ex.: straight-arm pulldown feito no B a 10/12 e depois no A a 14/12)
  const lx = lastForExercise(exId);
  if (lx && !lx.session.deload && lx.entry.slotId !== slot.id) {
    const os = slotById(lx.entry.slotId);
    const key = (s) => `${s.date}|${String(s.startedAt || 0).padStart(15, '0')}`;
    if (os && os.mode === 'double' && os.min === slot.min && os.max === slot.max && (!hist.length || key(lx.session) > key(hist[0].session))) hist = [lx, ...hist];
  }
  const range = slot.min === slot.max ? `${slot.min}` : `${slot.min}–${slot.max}`;
  let w = null;
  let reps = Array(slot.sets).fill(slot.min);
  let note = '';
  if (!hist.length) {
    if (slot.startPct) {
      w = roundW(exId, currentBenchE1RM() * slot.startPct);
      reps = Array(slot.sets).fill(Math.round((slot.min + slot.max) / 2));
    }
    else if (slot.startAdded !== undefined) w = slot.startAdded;
    else {
      const any = lastForExercise(exId);
      if (any) w = modeWeight(workSets(any.entry));
    }
    if (w === null) reps = Array(slot.sets).fill(null);
    note = w === null
      ? `Primeira vez: escolhe um peso com que consigas entre ${slot.min} e ${slot.max} reps e ainda te sobrem 2. Escreve o peso e as reps que fizeste. Nos próximos treinos a app pede +1 rep de cada vez; quando fizeres ${slot.max} em todas as séries, sobe o peso.`
      : slot.startPct
        ? `Primeira vez${exId === 'bench_paused' ? ' com pausa no peito' : ''}: ${slot.min} a ${slot.max} reps por série, deixando 2 na reserva. Afina na 1.ª série: se fizeres ${slot.max} com RPE 7 ou menos, sobe ${fmtNum(inc)} kg nas seguintes; se não conseguires ${slot.min} com 2 na reserva, desce ${fmtNum(inc)} kg. Quando fizeres ${slot.max} em todas as séries, a app sobe o peso.`
        : `Primeira vez: ${slot.min} a ${slot.max} reps por série, deixando 2 na reserva. Quando fizeres ${slot.max} em todas as séries, a app sobe o peso.`;
  } else {
    let ws = workSets(hist[0].entry);
    // Uma última série bem mais leve depois de 2 ou mais séries ao peso principal (ex.: 72,5 × 8, 8, 8 e
    // depois 50 × 8) é uma série extra de descarga, não um ajuste de peso: não conta para a progressão
    const topW = Math.max(...ws.map((x) => x.w ?? 0));
    const lastTop = ws.map((x) => x.w ?? 0).lastIndexOf(topW);
    const tail = ws.slice(lastTop + 1);
    const lighterTail = topW > 0 && ws.filter((x) => (x.w ?? 0) === topW).length >= 2 && tail.length && tail.every((x) => (x.w ?? 0) <= topW * 0.9);
    if (lighterTail) ws = ws.slice(0, lastTop + 1);
    let lw = modeWeight(ws);
    // Se foste mudando o peso durante o treino (por exemplo 60 → 50 → 45 kg à procura do peso certo),
    // o ponto de partida é o peso da última série, não o mais repetido nem o mais pesado.
    const weights = [...new Set(ws.map((x) => x.w ?? 0))];
    let adjusted = false;
    if (weights.length > 1) {
      const lastW = ws[ws.length - 1].w ?? 0;
      const lastReps = ws[ws.length - 1].reps || slot.min;
      lw = lastW;
      ws = Array.from({ length: slot.sets }, () => ({ w: lastW, reps: lastReps }));
      adjusted = weights;
    }
    const allMax = ws.length >= slot.sets && ws.every((s) => s.reps >= slot.max);
    const fail = ws.length < slot.sets || ws.some((s) => s.reps < slot.min);
    let prevFail = false;
    if (hist[1]) {
      const p = workSets(hist[1].entry);
      prevFail = modeWeight(p) === lw && (p.length < slot.sets || p.some((s) => s.reps < slot.min));
    }
    if (allMax) {
      w = roundW(exId, lw + inc);
      note = `Da última vez fizeste ${slot.max} reps em todas as séries com ${fmtNum(lw)} kg: hoje sobe para ${fmtNum(w)} kg e recomeça perto das ${slot.min} reps.${info.kind === 'machine' ? ' Se a máquina não tiver este peso, usa o mais próximo acima.' : ''}`;
      if (exId === 'bench') {
        // Quantas reps a RPE 8 este peso pede, pela força atual (em vez de recomeçar sempre no mínimo)
        const E = currentBenchE1RM();
        let r = slot.min;
        for (let k = slot.max; k >= slot.min; k--) if (E * pct(k, 8) >= w - 1e-9) { r = k; break; }
        reps = Array(slot.sets).fill(r);
        note = `Da última vez fizeste ${slot.max} reps em todas as séries com ${fmtNum(lw)} kg: hoje sobe para ${fmtNum(w)} kg. Pela tua força atual devem sair cerca de ${r} reps por série com 2 na reserva (RPE 8).`;
      }
    } else if (fail && prevFail) {
      w = roundW(exId, lw * 0.9);
      note = `Ficaste abaixo de ${slot.min} reps duas vezes seguidas: baixa o peso cerca de 10% e volta a subir.`;
    } else if (adjusted) {
      w = lw;
      reps = Array(slot.sets).fill(clamp(Math.round(ws[0].reps) + 1, slot.min, slot.max));
      note = `Da última vez foste ajustando o peso (${adjusted.map((x) => fmtNum(x)).join(' → ')} kg). Hoje começa nos ${fmtNum(lw)} kg em todas as séries, a RPE 8 a 9. Se passares das ${slot.max} reps longe do limite, sobe na série seguinte.`;
    } else {
      w = lw;
      // O mesmo objetivo em todas as séries (nada de 13, 20, 16): a mediana das reps da última vez, +1
      const sorted = ws.map((x) => x.reps || 0).sort((a, b) => a - b);
      const r = clamp(Math.round(sorted[Math.floor((sorted.length - 1) / 2)]) + 1, slot.min, slot.max);
      reps = Array(slot.sets).fill(r);
      note = `Da última vez: ${fmtNum(lw)} kg × ${ws.map((x) => fmtNum(x.reps)).join(', ')}${lighterTail ? `, e depois ${tail.map((x) => `${fmtNum(x.w ?? 0)} kg × ${fmtNum(x.reps)}`).join(', ')}` : ''}. Hoje: mesmo peso e ${r} reps em todas as séries (já está preenchido). Quando fizeres ${slot.max} em todas as séries, a app sobe o peso.`;
    }
  }
  // Supino: o peso das séries de volume nunca fica muito atrás da força atual (1RM estimado pela série
  // principal). Pelo menos o peso de 7 reps a RPE 8, arredondado para baixo.
  if (exId === 'bench' && w !== null && !deload && hist.length) {
    const floorW = Math.floor((currentBenchE1RM() * pct(slot.min + 1, 8)) / inc + 1e-9) * inc;
    if (floorW > w) {
      w = floorW;
      reps = Array(slot.sets).fill(slot.min + 1);
      note = `Pela tua série principal mais recente, este peso já está leve para ti: hoje ${fmtNum(w)} kg, ${slot.min + 1} reps por série com 2 na reserva (RPE 8). Se passares das ${slot.max} longe do limite, sobe na série seguinte.`;
    }
  }
  // Objetivo pedido pelo Pedro para o próximo treino deste slot (ex.: 72,5 kg × 8 no Supera B)
  const ov = BENCH_NEXT_VOLUME && BENCH_NEXT_VOLUME.slot === slot.id && planToday() >= BENCH_NEXT_VOLUME.from && planToday() <= BENCH_NEXT_VOLUME.until
    && !cached('nextVolumeDone', () => sessions().some((s) => s.date >= BENCH_NEXT_VOLUME.from && s.exercises.some((e) => e.slotId === slot.id && workSets(e).length)));
  if (ov && !deload) {
    w = BENCH_NEXT_VOLUME.w;
    reps = Array(slot.sets).fill(BENCH_NEXT_VOLUME.reps);
    note = BENCH_NEXT_VOLUME.note;
  }
  let n = slot.sets;
  if (deload) {
    n = deloadSets(slot.sets);
    if (w !== null) w = roundW(exId, w * 0.9);
    reps = Array(n).fill(slot.min);
    note = 'Semana de deload: menos séries e menos peso.';
  }
  const sets = Array.from({ length: n }, (_, i) => setObj('work', w, reps[i] === undefined ? slot.min : reps[i], { tReps: range }));
  const warm = info.kind === 'barbell' && info.tier === 'main' ? warmups(exId, w, false) : [];
  return { sets: [...warm, ...sets], note, target: `${n}×${range}` };
}

function buildReps(slot, exId, deload) {
  // A referência é a vez mais recente deste exercício, mesmo que tenha sido noutro dia (E1/E2):
  // os straight bar dips de quarta contam para o treino de sábado.
  let hist = lastEntries(slot.id, exId);
  const lx = lastForExercise(exId);
  if (lx && !lx.session.deload && (!hist.length || lx.session.id !== hist[0].session.id) && (!hist.length || (lx.session.date + (lx.session.startedAt || 0)) > (hist[0].session.date + (hist[0].session.startedAt || 0)))) hist = [lx, ...hist];
  const range = slot.min === slot.max ? `${slot.min}` : `${slot.min}–${slot.max}`;
  let reps = Array(slot.sets).fill(slot.min);
  let note = slot.note || `Reps limpas, todas iguais. Para quando a técnica falhar.`;
  if (hist.length) {
    const ws = workSets(hist[0].entry);
    const allMax = ws.length >= slot.sets && ws.every((s) => s.reps >= slot.max);
    const failed = ws.some((s) => (s.rpe || 0) >= 9.5);
    if (failed) {
      // Da última vez foi à falha: não pede mais reps; pede as mesmas (mesmo abaixo da gama) com reserva
      reps = Array.from({ length: slot.sets }, (_, i) => Math.max(1, Math.min(slot.max, ws[i] ? ws[i].reps : (ws[ws.length - 1] || {}).reps || slot.min)));
      note = 'Da última vez foste à falha (RPE 10). Hoje para com 1 a 2 reps de reserva (RPE 8), mesmo que faças menos reps do que a gama pede.';
    } else {
      // O mesmo objetivo em todas as séries: a mediana das reps da última vez, +1
      const sorted = ws.map((x) => x.reps || 0).sort((a, b) => a - b);
      const r = clamp(Math.round(sorted[Math.floor((sorted.length - 1) / 2)] || slot.min) + 1, slot.min, slot.max);
      reps = Array(slot.sets).fill(r);
      note = allMax ? 'Já fazes o topo da gama: mantém e foca-te em reps mais explosivas.' : `Da última vez: ${ws.map((x) => x.reps).join(', ')}. Hoje: ${r} reps em todas as séries.`;
    }
    if (slot.note) note = `${slot.note} ${note}`;
  }
  // Banda elástica: repete a da última vez em cada série (podes trocar ou tirar na série)
  let bands = [];
  if (hist.length) {
    const ws = workSets(hist[0].entry);
    bands = ws.map((x) => x.band || null);
    const used = [...new Set(bands.filter(Boolean))];
    if (used.length) note = `Da última vez usaste a banda de ${used.join(' e ')}. Se as reps saírem fáceis, experimenta uma mais leve ou sem banda. ${note}`;
  } else if (exInfo(exId).kind === 'band') bands = [lastBand()];
  let n = slot.sets;
  if (deload) { n = deloadSets(slot.sets); reps = Array(n).fill(slot.min); note = 'Semana de deload: menos séries.'; }
  return { sets: Array.from({ length: n }, (_, i) => setObj('work', null, reps[i] ?? slot.min, { tReps: range, ...(bands[i] || bands[bands.length - 1] ? { band: bands[i] || bands[bands.length - 1] } : {}) })), note, target: `${n}×${range}` };
}

function lastBand() {
  const l = lastForExercise('mu_band');
  const strongest = bandList().slice(-1)[0];
  // Primeira vez: começa pela banda mais forte que tens
  if (!l) return strongest ? strongest.label : 'média';
  const ws = workSets(l.entry);
  return (ws[ws.length - 1] && ws[ws.length - 1].band) || (strongest ? strongest.label : 'média');
}

function buildSkill(slot, deload) {
  const stage = MU_STAGES[muStage() - 1];
  const all = stage[slot.focus] || stage.main;
  const paused = all.filter((d) => pausedInfo(d.ex));
  // Regresso das negatives depois da pausa: 2 séries de 1, até saírem uma vez sem dor no cotovelo
  const back = PAUSED_EX.mu_negative && PAUSED_EX.mu_negative.elbow && planToday() >= PAUSED_EX.mu_negative.from && !elbowGate(PAUSED_EX.mu_negative).negClean;
  const drills = all.filter((d) => !paused.includes(d)).map((d) => (back && d.ex === 'mu_negative' ? { ...d, sets: 2, min: 1, max: 1, note: `Regresso depois da pausa: 2 séries de 1, bem lentas, e grava de lado. Se a dor no cotovelo passar de 3 em 10, para. ${(d.note || '').replace('Logo a seguir às tentativas. ', '')}`.trim() } : d));
  const pausedNote = paused.map((d) => (PAUSED_EX[d.ex].until ? ` ${EX[d.ex].name} em pausa até ${fmtDate(PAUSED_EX[d.ex].until)} (${PAUSED_EX[d.ex].reason}).` : ` ${EX[d.ex].name} em pausa ${PAUSED_EX[d.ex].reason}.`)).join('');
  return drills.map((d, i) => {
    const info = EX[d.ex];
    const n = deload ? deloadSets(d.sets) : d.sets;
    const range = d.min === d.max ? `${d.min}` : `${d.min}–${d.max}`;
    const band = info.kind === 'band' ? lastBand() : undefined;
    return {
      key: `${slot.id}_${i}`,
      slotId: `${slot.id}_${i}`,
      ex: d.ex,
      mode: 'skill',
      target: `${n}×${range}`,
      note: (i === 0 ? `Fase ${stage.n} do muscle-up (${stage.name.toLowerCase()}). Aquece primeiro os pulsos e faz 1 série de 5 pull-ups fáceis. Escreve as reps que fizeste de facto (0 se falhaste) e descansa 2 min entre séries.${pausedNote}${d.note ? ' ' : ''}` : '') + (d.note || ''),
      sets: Array.from({ length: n }, () => setObj('work', null, null, { tReps: range, ...(band ? { band } : {}) })),
    };
  }).map((e) => ({ ...e, prescribed: prescribedOf(e.sets) }));
}

// Cópia do que a app receitou, guardada com o treino para comparar mais tarde com o que fizeste
function prescribedOf(sets) {
  return sets.map((x) => {
    const o = { kind: x.kind, w: x.w ?? null, reps: x.reps ?? null };
    if (x.tReps) o.tReps = x.tReps;
    if (x.band) o.band = x.band;
    return o;
  });
}

// Isometrias: tempo fixo, ou com progressão (slot.progress = { max, step }): se da última vez
// aguentaste o tempo pedido em todas as séries, sobe step segundos, até max.
function buildHold(slot) {
  let sec = slot.seconds || 60;
  let note = slot.note || 'Braços esticados e ombros para baixo, afastados das orelhas: é a posição de partida das pull-ups. Regista os segundos que aguentaste.';
  if (slot.progress) {
    // Última vez que fizeste este exercício, em qualquer treino (o E1 e o E2 partilham a progressão)
    const last = entriesOf(slotEx(slot)).find(({ sets }) => sets.length);
    if (last) {
      const ws = last.sets;
      const prevT = Number((ws[0] || {}).tReps) || sec;
      const allOk = ws.length >= (slot.sets || 1) && ws.every((x) => (x.reps || 0) >= prevT);
      sec = allOk ? Math.min(slot.progress.max, prevT + slot.progress.step) : prevT;
      if (allOk && sec > prevT) note = `Da última vez aguentaste os ${prevT} s em todas as séries: hoje ${sec} s. ${note}`;
    }
  }
  return {
    sets: Array.from({ length: slot.sets || 1 }, () => setObj('work', null, sec, { tReps: `${sec}` })),
    note,
    target: `${slot.sets || 1}×${sec} s`,
  };
}

export function buildEntry(slot, deload) {
  if (slot.mode === 'skill') return buildSkill(slot, deload);
  const exId = slotEx(slot);
  let r;
  if (slot.mode === 'top_backoff') r = buildTopBackoff(slot, exId, deload);
  else if (slot.mode === 'reps') r = buildReps(slot, exId, deload);
  else if (slot.mode === 'hold') r = buildHold(slot);
  else if (slot.mode === 'rm_test') r = buildRmTest(slot, exId);
  else r = buildDouble(slot, exId, deload);
  return [{ key: slot.id, slotId: slot.id, ex: exId, mode: slot.mode, target: r.target, note: r.note, sets: r.sets, prescribed: prescribedOf(r.sets), ...(r.attempt ? { attempt: r.attempt } : {}) }];
}

// Pausa por causa do cotovelo: olha para os treinos do Estádio desde o início da pausa
function elbowGate(p) {
  const done = sessions().filter((x) => /^E/.test(x.day || '') && x.finishedAt && x.date >= p.from);
  const clean = (x) => { const pain = (x.feedback && x.feedback.pain) || []; return pain.length > 0 && !pain.includes('cotovelo'); };
  const lastClean = done.length > 0 && clean(done[0]); // sessions() vem do mais recente para o mais antigo
  const negClean = done.some((x) => clean(x) && x.exercises.some((e) => e.ex === 'mu_negative' && workSets(e).length));
  return { lastClean, negClean };
}

// Exercício em pausa hoje? (PAUSED_EX, entre from e until, inclusive)
export function pausedInfo(ex, iso = planToday()) {
  const p = ex && PAUSED_EX[ex];
  if (!p) return null;
  if (p.from && iso < p.from) return null;
  if (p.until && iso > p.until) return null;
  if (p.elbow) {
    const g = elbowGate(p);
    if (g.lastClean && (p.elbow === 'clean' || g.negClean)) return null;
  }
  return p;
}

// Data para a qual se está a montar o treino. Normalmente é hoje; ao ver um treino futuro (ex.: o de segunda, visto na
// quinta) é o dia desse treino, para valerem as regras desse dia: deload, objetivos marcados, pausas e exercícios por fazer
let buildIso = null;
const planToday = () => buildIso || todayISO();

export function buildSession(day, opts = {}) {
  buildIso = opts.iso || null;
  try {
    return buildSessionFor(day, opts.deload ?? isDeloadWeek(planToday()));
  } finally {
    buildIso = null;
  }
}

function buildSessionFor(day, deload) {
  const tpl = DAYS[day];
  let exercises = tpl.slots.filter((slot) => !pausedInfo(slot.ex)).flatMap((slot) => buildEntry(slot, deload));
  if (tpl.place === 'estadio' && ESTADIO_ONE_OFF && ESTADIO_ONE_OFF.date === planToday()) exercises = applyEstadioOneOff(day, exercises, ESTADIO_ONE_OFF);
  if (!deload && !tpl.manual) exercises = addCarryOver(tpl.place, addMovedAttempt(exercises));
  return { id: uid(), day, date: planToday(), startedAt: now(), deload, notes: '', exercises };
}

// Exercícios que ficaram por fazer nos últimos treinos do mesmo sítio (10/12, pedido do Pedro):
// entram no fim do treino de hoje, antes do dead hang, se ainda não foram feitos depois e se não estão já no plano.
// Ficam de fora: supino (não se repete), skill/explosivos (são para o início, fresco) e exercícios de pegada/pendurar.
const NO_CARRY = new Set(['bench', 'bench_paused', 'bench_close', 'mu_band', 'explosive_pull', 'australian_pull', 'dead_hang', 'false_grip_hang', 'false_grip_incline']);
const CARRY_DAYS = 14;
const CARRY_MAX = 2;
export function carryOverCandidates(place, todayExIds = []) {
  const today = planToday();
  const from = addDays(today, -CARRY_DAYS);
  const past = sessionsBetween(from, addDays(today, -1)).filter((s) => DAYS[s.day] && DAYS[s.day].place === place);
  const doneAfter = (ex, date) => entriesOf(ex).some(({ session, entry }) => session.date > date && entry.sets.some((x) => x.done && x.kind !== 'warm'));
  const out = [];
  const seen = new Set(todayExIds);
  for (const s of past) {
    const missed = [
      ...(s.skippedExercises || []),
      ...s.exercises.filter((e) => !e.sets.some((x) => x.done && x.kind !== 'warm')).map((e) => ({ ex: e.ex, slotId: e.slotId })),
    ];
    for (const m of missed) {
      if (!m.slotId || m.slotId.startsWith('X_') || seen.has(m.ex) || NO_CARRY.has(m.ex) || doneAfter(m.ex, s.date)) continue;
      const slot = slotById(m.slotId);
      if (!slot) continue;
      seen.add(m.ex);
      out.push({ slot, from: s });
      if (out.length >= CARRY_MAX) return out;
    }
  }
  return out;
}

function addCarryOver(place, exercises) {
  const cands = carryOverCandidates(place, exercises.map((e) => e.ex));
  if (!cands.length) return exercises;
  const extra = cands.flatMap(({ slot, from }) => [].concat(buildEntry(slot, false)).map((e) => {
    const [, m, d] = from.date.split('-');
    const why = `Ficou por fazer no ${DAYS[from.day].label} de ${+d}/${+m}. Fica no fim: se não houver tempo, salta.`;
    return { ...e, key: `${e.key || slot.id}_carry`, carry: from.date, note: e.note ? `${why} ${e.note}` : why };
  }));
  const out = [...exercises];
  const iHang = out.findIndex((e) => e.ex === 'dead_hang');
  out.splice(iHang >= 0 ? iHang : out.length, 0, ...extra);
  return out;
}

// Ajuste pontual de um treino do Estádio (ESTADIO_ONE_OFF): série de pull-ups no início e explosive pull-ups com banda
function applyEstadioOneOff(day, exercises, o) {
  const out = exercises.map((e) => {
    if (e.ex !== 'explosive_pull' || !o.explosiveBand) return e;
    const sets = e.sets.map((x) => ({ ...x, band: o.explosiveBand }));
    const extra = `Hoje com a banda de ${o.explosiveBand}, para treinar o caminho: em cada rep a barra tem de tocar no peito, abaixo das clavículas (vê o lembrete). Se já tocar com folga, troca para a de ${o.lighterBand}.`;
    return { ...e, sets, note: e.note ? `${e.note} ${extra}` : extra, prescribed: prescribedOf(sets) };
  });
  if (o.swap) {
    // Só hoje: troca um exercício por outro, com o mesmo número de séries e a mesma gama de reps
    const i = out.findIndex((e) => e.ex === o.swap.from);
    if (i >= 0) {
      const e = out[i];
      const sets = e.sets.filter((x) => x.kind !== 'warm').map((x) => ({ ...x, w: null, reps: null, done: false }));
      out[i] = { ...e, key: `${e.key}_swap`, ex: o.swap.to, note: o.swap.note, sets, prescribed: prescribedOf(sets) };
    }
  }
  if (o.sbdToWeighted) {
    // Só hoje: weighted pull-ups (mochila) no lugar dos straight bar dips
    const i = out.findIndex((e) => e.ex === 'sbd');
    if (i >= 0) {
      const sets = Array.from({ length: 3 }, () => setObj('work', null, null, { tReps: '3–5' }));
      out[i] = {
        key: `${day}_wpull`, slotId: `${day}_wpull`, ex: 'weighted_pullup', mode: 'double', target: '3×3–5',
        note: 'Só hoje, a teu pedido, no lugar dos straight bar dips. Mochila nas costas, alta, junto às omoplatas, com as alças bem apertadas. Pesa-te com a mochila e tira o teu peso: regista só esse peso extra (na primeira vez, até uns 5 kg). 3 séries de 3 a 5 reps com 2 na reserva, braços esticados em baixo e queixo acima da barra. Descansa 2 a 3 min. Se algum cotovelo doer acima de 2 em 10, para.',
        sets, prescribed: prescribedOf(sets),
      };
    }
  }
  if (o.pullMax) {
    const sets = [setObj('work', null, null, { tReps: `até ${o.pullMax}` })];
    out.unshift({
      key: `${day}_pullmax`, slotId: `${day}_pullmax`, ex: 'pullup', mode: 'reps', target: `1×até ${o.pullMax}`,
      note: `Só hoje, a teu pedido. Depois de aquecer (pulsos, ombros e 2 ou 3 pull-ups fáceis), 1 série de pull-ups até ao limite da boa forma, no máximo ${o.pullMax}. Conta só as reps com os braços esticados em baixo e o queixo acima da barra. Para quando a seguinte já não sairia completa: não forces uma rep a falhar a meio. Esta semana a regra dos cotovelos pede 2 reps na reserva; se o cotovelo passar de 2 em 10, para logo. Descansa 3 a 4 min antes do resto.`,
      sets, prescribed: prescribedOf(sets),
    });
  }
  return out;
}

export function slotById(slotId) {
  if (!slotId) return null;
  if (slotId.startsWith('X_')) return extraSlot(slotId.slice(2)); // exercício juntado à mão a meio de um treino
  for (const d of Object.values(DAYS)) {
    const s = d.slots.find((x) => x.id === slotId);
    if (s) return s;
  }
  return null;
}

// ---------- Juntar exercícios a meio do treino ----------
// Receita de um exercício juntado à mão: a do plano, se ele (ou uma variante) lá estiver, para a progressão continuar de
// onde ia; senão a do catálogo (add) ou uma conforme o tipo. O id começa por X_, para não se confundir com os do plano.
const ADD_DEFAULT = {
  hold: { mode: 'hold', sets: 3, seconds: 20 },
  bodyweight: { mode: 'reps', sets: 3, min: 6, max: 12 },
  band: { mode: 'reps', sets: 3, min: 2, max: 3 },
  weighted_bw: { mode: 'double', sets: 3, min: 4, max: 8, startAdded: 0 },
  barbell: { mode: 'double', sets: 3, min: 6, max: 10 },
  dumbbell: { mode: 'double', sets: 3, min: 8, max: 12 },
  machine: { mode: 'double', sets: 3, min: 8, max: 12 },
};
const PLAN_SLOTS = Object.values(DAYS).flatMap((d) => d.slots.filter((x) => x.ex && ['double', 'reps', 'hold'].includes(x.mode)).map((x) => ({ ...x, place: d.place })));

function extraSlot(ex, place) {
  const info = EX[ex];
  if (!info) return null;
  const inPlan = (id) => PLAN_SLOTS.find((x) => x.ex === id && x.place === place) || PLAN_SLOTS.find((x) => x.ex === id);
  const own = inPlan(ex);
  const like = own || info.add || (info.alts || []).map(inPlan).find(Boolean) || ADD_DEFAULT[info.kind];
  const { mode, sets, min, max, seconds, progress, startPct, startAdded } = like;
  const note = own || info.add ? like.note : '';
  return { id: `X_${ex}`, ex, mode, sets: Math.min(3, sets), min, max, seconds, progress, startPct: own || info.add ? startPct : undefined, startAdded, note };
}

// Progressão de um exercício juntado à mão: conta o que fizeste dele em qualquer treino com a mesma gama de reps
// (sem semanas de deload), do mais recente para o mais antigo
function extraHistory(slot) {
  return entriesOf(slot.ex).filter(({ session, entry, sets }) => {
    const like = slotById(entry.slotId);
    return !session.deload && !entry.otherMachine && sets.length && like && like.mode === 'double' && like.min === slot.min && like.max === slot.max;
  });
}

const placeOfDay = (session) => (DAYS[session.day] && DAYS[session.day].place) || 'supera';

// Zonas com dor marcada há pouco: nos treinos dos últimos 7 dias, até ao último em que marcaste "nenhuma"
export function soreSpots(iso = todayISO()) {
  const out = new Set();
  for (const x of sessionsBetween(addDays(iso, -7), iso)) {
    const pain = (x.feedback && x.feedback.pain) || [];
    if (pain.includes('nenhuma')) break;
    pain.forEach((v) => out.add(v));
  }
  return out;
}
const soreIn = (ex, sore) => (EX[ex].hard || []).filter((v) => sore.has(v));

// O exercício pronto a entrar no treino, com séries, reps e peso calculados como os do plano
export function extraEntry(ex, session) {
  const [e] = buildEntry(extraSlot(ex, placeOfDay(session)), session.deload);
  const paused = pausedInfo(ex);
  const sore = soreIn(ex, soreSpots(session.date));
  const warn = paused ? `Em pausa ${paused.until ? `até ${fmtDate(paused.until)} (${paused.reason})` : paused.reason}.` : '';
  const care = sore.length ? `Marcaste dor no ${sore.join(' e no ')} há pouco: se passar de 2 em 10, para.` : '';
  // "Primeira vez" só se for mesmo: pode só haver registos numa semana de deload ou com outra gama de reps
  const last = e.note.startsWith('Primeira vez') && lastForExercise(ex);
  const note = last ? `Última vez (${fmtDate(last.session.date)}): ${workSets(last.entry).map((x) => `${x.w ? `${fmtNum(x.w)} kg × ` : ''}${x.reps}`).join(', ')}.` : e.note;
  return { ...e, key: uid(), added: true, note: [warn, care, note].filter(Boolean).join(' ') };
}

// Um exercício escrito à mão, com as séries da última vez que o fizeste (se já o fizeste)
export function customEntry(name, session) {
  const last = customNames().find((x) => x.name.toLowerCase() === name.toLowerCase());
  const n = session.deload ? deloadSets(3) : 3;
  const sets = Array.from({ length: n }, (_, i) => { const p = last && (last.sets[i] || last.sets[last.sets.length - 1]); return setObj('work', p ? p.w ?? null : null, p ? p.reps : null); });
  return { key: uid(), slotId: null, ex: 'custom', name: last ? last.name : name, mode: 'free', target: '', added: true, note: '', sets };
}

// Os exercícios que já escreveste à mão, do mais recente para o mais antigo
export function customNames() {
  const seen = new Map();
  for (const { session, entry, sets } of entriesOf('custom')) {
    const k = (entry.name || '').toLowerCase();
    if (k && sets.length && !seen.has(k)) seen.set(k, { name: entry.name, date: session.date, sets, place: placeOfDay(session) });
  }
  return [...seen.values()];
}

// Onde entra: depois do que já começaste, e antes dos abdominais e da pegada que ainda faltam (que são para o fim)
export function extraPosition(session, ex) {
  const rank = (id, entry) => {
    const x = exInfo(id, entry);
    return x.group === 'pegada' ? 5 : x.group === 'abdominais' ? 4 : { main: 1, secondary: 2, skill: 2 }[x.tier] || 3;
  };
  const list_ = session.exercises;
  const started = list_.findLastIndex((e) => e.sets.some((x) => x.done));
  const mine = rank(ex);
  let i = list_.length;
  while (i - 1 > started && rank(list_[i - 1].ex, list_[i - 1]) > mine) i--;
  return i;
}

const PUSH = new Set(['dips', 'sbd', 'bench_close', 'dip_support', 'pike_pushup', 'ohp_db', 'ohp_bar', 'ohp_machine']);
const isPush = (id) => PUSH.has(id) || EX[id].group === 'peito';
const isPull = (id) => EX[id].group === 'costas' && id !== 'back_ext';
// Variantes do mesmo exercício: com uma no treino, a outra acrescenta pouco
const VARIANTS = [
  ['bench', 'bench_paused', 'bench_close'], ['row', 'row_db', 'row_chest'], ['curl', 'hammer_curl', 'cable_curl', 'preacher_curl'],
  ['pullup', 'pullup_slow', 'archer_pull', 'weighted_pullup', 'chinup', 'c2b', 'explosive_pull', 'waist_pull'],
  ['lateral_raise', 'lateral_cable', 'lateral_machine'], ['triceps_pushdown', 'triceps_overhead'], ['hanging_leg_raise', 'toes_to_bar', 'knee_raise'],
];

// O que se pode juntar a este treino. Cada ideia: { ex, name, group, here (faz-se neste sítio), why, last, target, sore, paused }
//   top   os sugeridos, do melhor para o pior: só exercícios que se fazem neste sítio, que ainda não estão no treino, que não
//         estão em pausa e que não carregam uma zona com dor marcada há pouco. Pernas nunca (não estão no plano dele)
//   all   todos, para a lista e para a pesquisa
export function exerciseIdeas(session) {
  const place = placeOfDay(session);
  const at = place === 'estadio' ? 'no Estádio' : 'no Supera';
  const iso = session.date;
  const sore = soreSpots(iso);
  const inside = new Set(session.exercises.map((e) => e.ex));
  const started = session.exercises.some((e) => e.sets.some((x) => x.done));
  const count = { push: 0, pull: 0 };
  const groups = {};
  for (const e of session.exercises) {
    if (!EX[e.ex]) continue;
    const n = e.sets.filter((x) => x.kind !== 'warm').length;
    if (isPush(e.ex)) count.push += n;
    if (isPull(e.ex)) count.pull += n;
    groups[EX[e.ex].group] = (groups[EX[e.ex].group] || 0) + 1;
  }
  const before = (ex) => entriesOf(ex).filter(({ session: x, sets }) => sets.length && x.id !== session.id && x.date <= iso);
  const past = Object.fromEntries(Object.keys(EX).map((ex) => [ex, before(ex)]));
  // Há quantos dias trabalhaste cada grupo de músculos
  const rested = {};
  for (const [ex, hits] of Object.entries(past)) {
    if (!hits.length) continue;
    const d = daysBetween(hits[0].session.date, iso);
    const g = EX[ex].group;
    if (rested[g] === undefined || d < rested[g]) rested[g] = d;
  }
  const carried = new Map(carryOverCandidates(place, [...inside]).map(({ slot, from }) => [slotEx(slot), from.date]));
  const tomorrow = upcomingPlan(iso, 1).find((u) => u.place);
  const next = new Set(tomorrow ? DAYS[tomorrow.day].slots.map((x) => x.ex) : []);

  const all = Object.entries(EX).map(([ex, x]) => {
    const hits = past[ex];
    const hereTimes = hits.filter(({ session: q }) => placeOfDay(q) === place).length;
    const addedHere = hits.filter(({ session: q, entry }) => entry.added && placeOfDay(q) === place);
    const slot = extraSlot(ex, place);
    const n = session.deload ? deloadSets(slot.sets) : slot.sets;
    const idea = {
      ex, name: x.name, group: x.group, pt: x.pt, here: x.at.includes(place[0]) || hereTimes > 0, inside: inside.has(ex),
      last: hits.length ? { date: hits[0].session.date, entry: hits[0].entry } : null, sore: soreIn(ex, sore), paused: pausedInfo(ex),
      target: slot.mode === 'hold' ? `${slot.sets}×${slot.seconds} s` : `${n}×${slot.min === slot.max ? slot.min : `${slot.min}–${slot.max}`}`, points: 0, why: '',
    };
    // Manda o motivo mais forte; os outros não se somam, para um exercício conhecido valer mais do que um que nunca fizeste
    let need = 0;
    const reason = (pts, why) => { if (pts > need) { need = pts; idea.why = why; } };
    if (carried.has(ex)) reason(6, `Ficou por fazer a ${fmtDate(carried.get(ex))}.`);
    if (isPush(ex) && count.pull > 2 * count.push) reason(5, count.push ? `Hoje tens ${count.pull} séries a puxar e só ${count.push} a empurrar.` : 'Hoje só tens séries a puxar: este empurra.');
    if (isPull(ex) && count.push > 2 * count.pull) reason(5, count.pull ? `Hoje tens ${count.push} séries a empurrar e só ${count.pull} a puxar.` : 'Hoje só tens séries a empurrar: este puxa.');
    if (!groups[x.group] && !['pegada', 'skill'].includes(x.group)) {
      const d = rested[x.group];
      const g = x.group.replace(/^./, (c) => c.toUpperCase());
      reason(d === undefined || d >= 7 ? 4 : 1.5, `${g}: este treino não tem${d >= 7 ? ` e há ${d} dias que não fazes` : ''}.`);
    }
    if (addedHere.length) reason(3, `Já o juntaste ${at} a ${fmtDate(addedHere[0].session.date)}.`);
    if (x.why) reason(2, x.why);
    if (hereTimes) reason(1, `Já o fizeste ${hereTimes === 1 ? 'uma vez' : `${hereTimes} vezes`} ${at}.`);
    idea.points = need + (hereTimes ? 2 + Math.min(0.9, hereTimes / 20) : hits.length ? 1.8 : 0) + Math.min(3, addedHere.length * 1.5)
      - (groups[x.group] >= 2 || VARIANTS.some((v) => v.includes(ex) && v.some((o) => o !== ex && inside.has(o))) ? 3 : 0)
      - (x.tier === 'skill' && started ? 3 : 0) // técnica é para o início, fresco
      - (x.group === 'pegada' ? 2 : 0)
      - (next.has(ex) || (hits.length && daysBetween(hits[0].session.date, iso) <= 1) ? 2 : 0); // foi ontem ou é amanhã
    return idea;
  });

  const top = [];
  const perGroup = {};
  for (const i of all.filter((q) => q.here && !q.inside && !q.paused && !q.sore.length && q.group !== 'pernas' && q.points >= 2 && q.why)
    .sort((a, b) => b.points - a.points || (b.last ? 1 : 0) - (a.last ? 1 : 0) || byText(b.last ? b.last.date : '', a.last ? a.last.date : ''))) {
    if ((perGroup[i.group] || 0) >= 2 || VARIANTS.some((v) => v.includes(i.ex) && top.some((t) => v.includes(t.ex)))) continue;
    perGroup[i.group] = (perGroup[i.group] || 0) + 1;
    top.push(i);
    if (top.length === 5) break;
  }
  return { place, top, all, sore: [...sore].filter((v) => v !== 'outro') };
}

// Tempo estimado do treino
export function estimateMinutes(session) {
  let sec = 0;
  for (const e of session.exercises) {
    const rest = restFor(e.ex);
    for (const s of e.sets) sec += s.kind === 'warm' ? 60 : 40 + rest;
  }
  return Math.round(sec / 60 / 5) * 5;
}

// ---------- Recordes ----------
export function sessionPRs(session) {
  const prs = [];
  const before = (s) => s.id !== session.id && (s.date < session.date || (s.date === session.date && (s.startedAt || 0) < (session.startedAt || 0)));
  const exIds = [...new Set(session.exercises.map((e) => e.ex))];
  for (const exId of exIds) {
    const info = exInfo(exId);
    if (!EX[exId]) continue;
    const sets = session.exercises.filter((e) => e.ex === exId).flatMap(workSets);
    if (!sets.length) continue;
    const priorSets = [];
    for (const { session: s, sets: ss } of entriesOf(exId)) if (before(s)) for (const set of ss) priorSets.push({ ...set, date: s.date });
    if (exId === 'bench') {
      const b = S().baseline.bench;
      priorSets.push({ w: b.w, reps: b.reps, rpe: b.rpe, date: S().baseline.date || session.date });
    }
    if (info.kind === 'bodyweight' || info.kind === 'band' || info.kind === 'hold') {
      const best = Math.max(...sets.map((s) => s.reps));
      const pb = priorSets.length ? Math.max(...priorSets.map((s) => s.reps)) : 0;
      if (priorSets.length && best > pb) prs.push(info.kind === 'hold' ? `${info.name}: ${best} s, o teu recorde` : `${info.name}: ${best} reps seguidas, o teu recorde`);
      continue;
    }
    if (info.tier === 'accessory') {
      const top = Math.max(...sets.map((s) => s.w || 0));
      const prevTop = priorSets.length ? Math.max(...priorSets.map((s) => s.w || 0)) : 0;
      if (priorSets.length && top > prevTop) prs.push(`${info.name}: ${fmtNum(top)} kg, o peso mais alto até agora`);
      continue;
    }
    // Recorde de reps a um dado peso (ou mais pesado)
    let repPR = null;
    for (const s of sets) {
      if (!s.w && info.kind !== 'weighted_bw') continue;
      const atOrAbove = priorSets.filter((p) => (p.w || 0) >= (s.w || 0));
      const pb = atOrAbove.length ? Math.max(...atOrAbove.map((p) => p.reps)) : 0;
      if (priorSets.length && s.reps > pb && (!repPR || s.w > repPR.w || (s.w === repPR.w && s.reps > repPR.reps))) repPR = s;
    }
    if (repPR) {
      const wTxt = info.kind === 'weighted_bw' ? `+${fmtNum(repPR.w || 0)} kg` : `${fmtNum(repPR.w)} kg`;
      prs.push(`${info.name}: ${wTxt} × ${repPR.reps}, recorde para este peso`);
    }
    const best = Math.max(...sets.map((s) => setE1rm(exId, s, session.date) || 0));
    const pbE = priorSets.length ? Math.max(...priorSets.map((s) => setE1rm(exId, s, s.date) || 0)) : 0;
    if (priorSets.length && best > pbE + 0.05) {
      const val = info.kind === 'weighted_bw' ? `+${fmt1(best - bodyweightAt(session.date))} kg` : `${fmt1(best)} kg`;
      prs.push(`${info.name}: novo 1RM estimado de ${val}`);
    }
  }
  return prs;
}

// ---------- Objetivos ----------
export const TARGET_80x6 = e1rm(80, 6, 10);

export function allSets(exId) {
  const out = [];
  for (const { session, sets } of entriesOf(exId)) for (const set of sets) out.push({ ...set, date: session.date });
  return out;
}

// As melhores séries de bench press, da mais pesada para a mais leve: só as que nenhuma outra bate (com o mesmo peso ou mais
// e as mesmas reps ou mais). Uma marca repetida conta pela primeira vez
export function benchRecords() {
  return cached('benchRecords', () => {
    const b = S().baseline;
    const all = [{ w: b.bench.w, reps: b.bench.reps, date: b.date || '' }];
    for (const { session, entry, sets } of entriesOf('bench')) {
      if (!entry.otherMachine) for (const s of sets) all.push({ w: s.w, reps: s.reps, date: session.date, sessionId: session.id });
    }
    const out = [];
    let reps = 0;
    for (const s of all.filter((x) => x.w > 0).sort((x, y) => y.w - x.w || y.reps - x.reps || byText(x.date, y.date))) {
      if (s.reps > reps) { out.push(s); reps = s.reps; }
    }
    return out;
  });
}

export function goals() {
  return cached('goals', calcGoals);
}

function calcGoals() {
  const hist = benchHistory();
  const E = currentBenchE1RM();
  const base = hist.length ? hist[0].e1rm : E;
  const bench = allSets('bench');
  const b = S().baseline.bench;
  const withBase = [...bench, { w: b.w, reps: b.reps }];
  const at80 = withBase.filter((s) => s.w >= 80);
  const best80 = at80.length ? Math.max(...at80.map((s) => s.reps)) : 0;
  const best100 = bench.some((s) => s.w >= 100);
  const heaviest = withBase.length ? Math.max(...withBase.map((s) => s.w || 0)) : 0;
  const prog = (t) => clamp((E - base) / (t - base), 0, 1);
  const m = milestoneMap();
  const core = MILESTONES.filter((x) => !x.bonus);
  const coreDone = core.filter((x) => m[x.id].achieved).length;
  return [
    {
      id: 'b80x6', title: 'Bench press 80 kg × 6', color: 'blue', done: best80 >= 6,
      progress: best80 >= 6 ? 1 : prog(TARGET_80x6),
      big: best80 ? `80 × ${best80}` : '—',
      detail: best80 >= 6 ? 'Objetivo cumprido.' : `Melhor série com 80 kg ou mais: ${best80 ? best80 + ' reps' : 'ainda nenhuma'}. Precisas de um 1RM estimado de cerca de ${fmt1(TARGET_80x6)} kg.`,
      target: TARGET_80x6,
    },
    {
      id: 'b100', title: 'Bench press 100 kg × 1', color: 'red', done: best100,
      progress: best100 ? 1 : prog(100),
      big: `${fmt1(E)} kg`,
      detail: best100 ? 'Objetivo cumprido.' : `1RM estimado atual. Série mais pesada até agora: ${fmtNum(heaviest)} kg.`,
      target: 100,
    },
    {
      id: 'mu', title: 'Muscle-up', color: 'green', done: m.mu1.achieved,
      progress: coreDone / core.length,
      big: `${coreDone}/${core.length}`,
      detail: m.mu1.achieved ? 'Objetivo cumprido. Agora, reps seguidas.' : `Marcos cumpridos. Fase atual: ${MU_STAGES[muStage() - 1].name.toLowerCase()}.`,
    },
  ];
}

// Previsão linear sobre o máximo semanal do 1RM estimado (últimas 10 semanas)
export function forecast(target) {
  const E = currentBenchE1RM();
  if (E >= target) return { status: 'done' };
  const wk = weeklyBenchMax();
  const cutoff = addDays(todayISO(), -70);
  const pts = wk.filter(([w]) => w >= cutoff).map(([w, y]) => ({ x: daysBetween(cutoff, w), y }));
  if (pts.length < 3) return { status: 'few', needed: 3 - pts.length };
  const reg = linreg(pts);
  if (!reg || reg.slope * 7 < 0.15) return { status: 'flat', weekly: reg ? reg.slope * 7 : 0 };
  // Conta a partir do 1RM atual. A reta pode já ir mais acima, e daí saía uma data que já passou
  const days = (target - E) / reg.slope;
  if (days > 730) return { status: 'far', weekly: reg.slope * 7 };
  return { status: 'ok', weekly: reg.slope * 7, date: Date.now() + days * DAY_MS };
}

// ---------- Peso corporal ----------
function avgBetween(entries, fromIso, toIso) {
  const v = entries.filter((e) => e.date >= fromIso && e.date <= toIso).map((e) => e.kg);
  return v.length ? mean(v) : null;
}

export function bwMovingAvg() {
  const e = bodyweightEntries();
  let i0 = 0; // primeira pesagem dentro dos 7 dias
  return e.map((x, i) => {
    const from = addDays(x.date, -6);
    while (e[i0].date < from) i0++;
    return { date: x.date, kg: x.kg, avg: mean(e.slice(i0, i + 1).map((p) => p.kg)) };
  });
}

export function bwStats() {
  const e = bodyweightEntries();
  if (!e.length) return null;
  const today = todayISO();
  const last = e[e.length - 1];
  const ref = daysBetween(last.date, today) <= 6 ? today : last.date;
  const avgNow = avgBetween(e, addDays(ref, -6), ref);
  const avgPrev = avgBetween(e, addDays(ref, -13), addDays(ref, -7));
  const avgPrev2 = avgBetween(e, addDays(ref, -20), addDays(ref, -14));
  const weekly = avgNow !== null && avgPrev !== null ? avgNow - avgPrev : null;
  const weeklyPrev = avgPrev !== null && avgPrev2 !== null ? avgPrev - avgPrev2 : null;
  let status;
  if (S().bwGoal === 'maintain') {
    if (weekly === null) status = { level: 'info', text: 'Regista o peso 3 a 4 manhãs por semana; em duas semanas já há tendência.' };
    else if (Math.abs(weekly) <= 0.15) status = { level: 'ok', text: 'Peso estável, como pretendes.' };
    else status = { level: 'warn', text: weekly > 0 ? 'A média está a subir. Se quiseres manter, come um pouco menos.' : 'A média está a descer. Se quiseres manter, come um pouco mais.' };
  } else if (weekly === null) {
    status = { level: 'info', text: 'Regista o peso 3 a 4 manhãs por semana; em duas semanas já há tendência.' };
  } else if (weekly < 0.05 && weeklyPrev !== null && weeklyPrev < 0.05) {
    status = { level: 'warn', text: 'A média não sobe há 2 semanas. Acrescenta algo fixo ao teu dia: um shaker de leite com whey e aveia instantânea, um copo de leite e uma banana, ou uma porção extra de arroz ou massa.' };
  } else if (weekly < 0.05) {
    status = { level: 'soft', text: 'Esta semana a média não subiu. Se se repetir na próxima, come mais.' };
  } else if (weekly < 0.1) {
    status = { level: 'ok', text: 'A subir, um pouco abaixo do alvo. Se puderes, come um pouco mais.' };
  } else if (weekly <= 0.35) {
    status = { level: 'ok', text: 'No ritmo certo. Continua igual.' };
  } else {
    status = { level: 'soft', text: 'A subir depressa. Nas primeiras semanas com creatina é normal (é água). Se a cintura estiver a crescer, tira um pouco.' };
  }
  return { last, avgNow, weekly, status, count: e.length };
}

// ---------- Notas de execução dos exercícios ----------
// Uma nota aplica-se a um exercício a partir de uma data (ex, from, until) ou a um treino concreto (slotId, date).
// Guardam-se no próprio treino (entry.execution) para o histórico saber como foi feito.
export function executionFor(entry, date) {
  const notes = list('exerciseNotes');
  const hit = notes.find((n) => n.slotId && n.date === date && n.slotId === entry.slotId)
    || notes.find((n) => n.ex && n.ex === entry.ex && (!n.from || date >= n.from) && (!n.until || date <= n.until));
  if (!hit) return null;
  const { id, updatedAt, createdAt, ...rest } = hit;
  return { ...rest, noteId: id };
}

// Lembretes por esconder, do mais antigo para o mais recente
const openReminders = () => cachedAll('reminders', () => list('reminders').filter((r) => !r.dismissedAt).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)));

// Lembretes ativos para um exercício (por exemplo, dicas tiradas de um vídeo), do mais recente para o mais antigo
export function remindersFor(exId, iso = todayISO()) {
  return openReminders().filter((r) => (r.ex || []).includes(exId) && (!r.from || iso >= r.from) && (!r.until || iso <= r.until)).reverse();
}

// Lembretes gerais (sem exercício): aparecem todos os dias no ecrã Hoje
export function generalReminders(iso = todayISO()) {
  return openReminders().filter((r) => !(r.ex || []).length && (!r.from || iso >= r.from) && (!r.until || iso <= r.until));
}

// Falta copiar notas ou lembretes para este treino? (ver annotateSession)
export function lacksNotes(session) {
  return (session.exercises || []).some((e) => (!e.reminders && remindersFor(e.ex, session.date).length) || (!e.execution && executionFor(e, session.date)));
}

export function annotateSession(session) {
  let changed = false;
  for (const e of session.exercises || []) {
    const rs = remindersFor(e.ex, session.date).map((r) => r.id);
    if (rs.length && !e.reminders) { e.reminders = rs; changed = true; }
    if (e.execution) continue;
    const x = executionFor(e, session.date);
    if (x) { e.execution = x; changed = true; }
  }
  return changed;
}

// ---------- Ombros ----------
export const SIDE_DELT_EX = ['lateral_raise', 'lateral_cable', 'lateral_machine'];

export function shoulderEntries() {
  return list('shoulders').sort((a, b) => byText(a.date, b.date));
}

// Perímetro dos ombros, variação e relação ombros/cintura (com a medição de cintura mais próxima, até 10 dias)
export function shoulderStats() {
  const sh = shoulderEntries();
  if (!sh.length) return null;
  const last = sh[sh.length - 1];
  const first = sh[0];
  const daysSince = daysBetween(last.date, todayISO());
  const ws = list('waist');
  const nearWaist = (iso) => {
    const c = ws.filter((w) => Math.abs(daysBetween(w.date, iso)) <= 10).sort((a, b) => Math.abs(daysBetween(a.date, iso)) - Math.abs(daysBetween(b.date, iso)));
    return c.length ? c[0].cm : null;
  };
  const ratio = (e) => { const w = nearWaist(e.date); return w ? e.cm / w : null; };
  return {
    last, first, daysSince, entries: sh,
    change: sh.length > 1 ? last.cm - first.cm : null,
    ratio: ratio(last), ratioFirst: sh.length > 1 ? ratio(first) : null,
    ratios: sh.map((e) => ({ date: e.date, r: ratio(e) })).filter((x) => x.r),
  };
}

// Séries de ombro lateral por semana (média das últimas 4 semanas com treino)
export function sideDeltSets(weeks = 4, iso = todayISO()) {
  const out = [];
  for (let i = 0; i < weeks; i++) {
    const ws = addDays(weekStart(iso), -7 * i);
    const we = addDays(ws, 6);
    let n = 0;
    for (const s of sessions()) {
      if (s.date < ws || s.date > we) continue;
      for (const e of s.exercises) if (SIDE_DELT_EX.includes(e.ex)) n += workSets(e).length;
    }
    out.push({ week: ws, sets: n });
  }
  return out;
}

// ---------- Cintura ----------
export function waistEntries() {
  return list('waist').sort((a, b) => byText(a.date, b.date));
}

function bwAround(iso) {
  const e = bodyweightEntries().filter((b) => Math.abs(daysBetween(b.date, iso)) <= 3);
  return e.length ? mean(e.map((b) => b.kg)) : bodyweightAt(iso);
}

// Compara a cintura com o peso nas últimas semanas (regra prática: até ~1 cm por kg ganho é sobretudo músculo)
export function waistStats() {
  const w = waistEntries();
  if (!w.length) return null;
  const last = w[w.length - 1];
  const daysSince = daysBetween(last.date, todayISO());
  const cutoff = addDays(last.date, -42);
  const ref = w.find((x) => x.date >= cutoff && daysBetween(x.date, last.date) >= 14) || null;
  if (!ref) {
    return { last, daysSince, status: { level: 'info', text: 'Mede uma vez por semana. A partir de 2 semanas de medições a app compara a cintura com o peso.' } };
  }
  const dWaist = last.cm - ref.cm;
  const dBw = bwAround(last.date) - bwAround(ref.date);
  const since = `Desde ${fmtDate(ref.date)}: peso ${fmtSigned(dBw)} kg, cintura ${fmtSigned(dWaist)} cm.`;
  let status;
  if (dBw >= 0.3) {
    status = dWaist <= dBw * 1.0
      ? { level: 'ok', text: `${since} A cintura sobe pouco face ao peso: estás a ganhar sobretudo músculo.` }
      : { level: 'warn', text: `${since} A cintura está a subir mais de 1 cm por cada kg. É sinal de gordura a mais: corta um pouco, por exemplo o batido extra.` };
  } else if (dWaist >= 1) {
    status = { level: 'soft', text: `${since} A cintura subiu sem o peso subir. Confirma que medes sempre da mesma forma (de manhã, à altura do umbigo).` };
  } else {
    status = { level: 'info', text: `${since} Sem grandes mudanças.` };
  }
  return { last, ref, dWaist, dBw, daysSince, status };
}

// ---------- Hábitos e corrida ----------
export function proteinTarget() {
  return Math.round((latestBodyweight() * (S().proteinPerKg || 1.8)) / 5) * 5;
}

export function habitsFor(iso) {
  return get('habits', iso) || { date: iso, protein: 0, creatine: false, sleep: null, shake: false };
}

// Dias da semana de iso em que marcaste recuperação ativa (habits.recovery: 'casa' ou 'gym'). Não conta como treino
export function recoveryDays(iso = todayISO()) {
  const from = weekStart(iso);
  return Array.from({ length: 7 }, (_, i) => addDays(from, i)).filter((d) => habitsFor(d).recovery);
}

// Sono em 3 níveis: menos de 7 h, entre 7 e 8 h, 8 h ou mais. Vem do botão do Hoje (sleepBand)
// ou das horas registadas em Corpo.
export const SLEEP_BANDS = [
  { value: 'lt7', label: 'Menos de 7 h', short: '−7h' },
  { value: '7to8', label: 'Entre 7 e 8 h', short: '7–8h' },
  { value: 'ge8', label: '8 h ou mais', short: '8h+' },
];

export function bandForHours(x) {
  return x < 7 ? 'lt7' : x < 8 ? '7to8' : 'ge8';
}

export function sleepBand(h) {
  if (!h) return null;
  if (h.sleepBand) return h.sleepBand;
  if (h.sleep !== null && h.sleep !== undefined) return bandForHours(h.sleep);
  if (h.sleepOk === false) return 'lt7';
  if (h.sleepOk === true) return '7to8';
  return null;
}

// "Bom" = 7 h ou mais
export function sleepOk(h) {
  const b = sleepBand(h);
  return b === null ? null : b !== 'lt7';
}

export function sleepWeek(iso = todayISO()) {
  const ws = weekStart(iso);
  const out = { lt7: 0, '7to8': 0, ge8: 0, logged: 0 };
  for (let d = ws; d <= iso; d = addDays(d, 1)) {
    const v = sleepBand(get('habits', d));
    if (v) { out[v]++; out.logged++; }
  }
  return out;
}

export function habitStreak(field) {
  return cachedAll(`streak ${field}`, () => calcStreak(field));
}

function calcStreak(field) {
  let n = 0;
  let d = todayISO();
  if (!habitsFor(d)[field]) d = addDays(d, -1);
  while (habitsFor(d)[field]) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

export function creatineStreak() {
  return habitStreak('creatine');
}

export function runs() {
  return cachedAll('runs', () => list('runs').sort((a, b) => byText(b.date, a.date)));
}

export function weekSummary(iso = todayISO()) {
  const ws = weekStart(iso);
  const we = addDays(ws, 6);
  const w = weekStatus(iso);
  const rr = runs().filter((r) => r.date >= ws && r.date <= we);
  return { sessions: w.done, target: w.target, status: w, km: rr.reduce((a, r) => a + (r.km || 0), 0), runs: rr.length };
}

// ---------- Compras e stock ----------
// Estados do stock: encomendado → fechado (em casa) → uso → acabou
export function stockItems() {
  const order = { uso: 0, fechado: 1, encomendado: 2, acabou: 3 };
  return cachedAll('stock', () => list('stock').sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9) || (a.name || '').localeCompare(b.name || '')));
}

export function purchases() {
  return cachedAll('purchases', () => list('purchases').sort((a, b) => byText(b.date || '', a.date || '')));
}

export function stockLabel(kind) {
  return (STOCK_KINDS[kind] || STOCK_KINDS.other).label;
}

export function dailyUse(it) {
  return (Number(it.servingG) || 0) * (it.perDay ?? 1);
}

// Gramas que restam num artigo
export function stockLeft(it, iso = todayISO()) {
  if (it.status === 'acabou') return 0;
  if (it.status !== 'uso') return Number(it.sizeG) || 0;
  const base = it.leftG ?? (Number(it.sizeG) || 0);
  const from = it.leftOn || it.openedOn || iso;
  let used;
  if (it.kind === 'creatine') {
    // Para a creatina conta os dias marcados na app (desde a data de referência)
    const taken = cachedAll('creatineDays', () => list('habits').filter((h) => h.creatine).map((h) => h.date));
    const n = taken.filter((d) => d >= from && d <= iso).length;
    const days = Math.max(0, daysBetween(from, iso));
    used = (n || days) * (Number(it.servingG) || 0);
  } else {
    used = dailyUse(it) * Math.max(0, daysBetween(from, iso));
  }
  return Math.max(0, base - used);
}

export function stockDaysLeft(it, iso = todayISO()) {
  const d = dailyUse(it);
  if (!d) return null;
  return stockLeft(it, iso) / d;
}

// Cobertura por tipo: o que está em uso mais o que já está em casa ou encomendado
export function stockCoverage(iso = todayISO()) {
  const out = {};
  for (const it of stockItems()) {
    if (it.status === 'acabou' || !STOCK_KINDS[it.kind] || it.kind === 'other') continue;
    const c = out[it.kind] || (out[it.kind] = { kind: it.kind, label: stockLabel(it.kind), inUse: null, spareG: 0, arrivingG: 0, daily: 0 });
    if (it.status === 'uso') { c.inUse = it; c.daily = dailyUse(it); }
    else if (it.status === 'fechado') c.spareG += Number(it.sizeG) || 0;
    else if (it.status === 'encomendado') c.arrivingG += Number(it.sizeG) || 0;
    if (!c.daily) c.daily = dailyUse(it) || dailyUse(STOCK_KINDS[it.kind]);
  }
  for (const c of Object.values(out)) {
    const leftNow = c.inUse ? stockLeft(c.inUse, iso) : 0;
    c.leftNow = leftNow;
    c.daysInUse = c.daily ? leftNow / c.daily : null;
    c.daysTotal = c.daily ? (leftNow + c.spareG + c.arrivingG) / c.daily : null;
    c.runOut = c.daysTotal !== null ? addDays(iso, Math.floor(c.daysTotal)) : null;
  }
  return out;
}

// Valor de um artigo de uma compra (preço total da linha, ou quantidade × preço unitário)
export function itemValue(i) {
  if (i.price != null) return Number(i.price) || 0;
  if (i.unitPrice != null) return (Number(i.unitPrice) || 0) * (Number(i.qty) || 1);
  return 0;
}

// Total de uma compra: o total registado ou, se não houver, a soma dos artigos
export function purchaseTotal(p) {
  if (p.total != null && p.total !== '') return Number(p.total) || 0;
  return (p.items || []).reduce((a, i) => a + itemValue(i), 0);
}

// Gastos de um mês, por categoria. O limite mensal é opcional (0 = sem limite).
export function monthSpend(iso = todayISO()) {
  const ym = iso.slice(0, 7);
  const byCat = {};
  let total = 0;
  let count = 0;
  for (const p of purchases()) {
    if ((p.date || '').slice(0, 7) !== ym) continue;
    const v = purchaseTotal(p);
    byCat[p.category || 'outro'] = (byCat[p.category || 'outro'] || 0) + v;
    total += v;
    count++;
  }
  const gear = byCat.material || 0;
  const food = total - gear;
  const day = Number(iso.slice(8, 10));
  const daysInMonth = new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)), 0).getDate();
  return { total, food, gear, byCat, count, perWeek: (total / Math.max(1, day)) * 7, daysInMonth, budget: Number(S().budgetMonthly) || 0 };
}

// Gastos dos últimos meses (o mais recente primeiro)
export function spendHistory(months = 6, iso = todayISO()) {
  const out = [];
  let y = Number(iso.slice(0, 4));
  let m = Number(iso.slice(5, 7));
  for (let i = 0; i < months; i++) {
    const ym = `${y}-${String(m).padStart(2, '0')}`;
    const r = monthSpend(`${ym}-${i === 0 ? iso.slice(8, 10) : '28'}`);
    if (r.count || i === 0) out.push({ ym, ...r });
    m--;
    if (!m) { m = 12; y--; }
  }
  return out;
}

// Sugestões: o que repor, o que abrir, encomendas a chegar e orçamento
export function stockSuggestions(iso = todayISO()) {
  const out = [];
  for (const c of Object.values(stockCoverage(iso))) {
    if (c.inUse && c.leftNow <= 0 && c.spareG > 0) {
      out.push({ level: 'soft', kind: c.kind, text: `${c.label}: o que estava em uso já deve ter acabado. Abre o próximo e marca-o como "Em uso".` });
    }
    if (c.daysTotal === null) continue;
    const days = Math.floor(c.daysTotal);
    if (days <= 21) {
      const orderBy = addDays(iso, Math.max(0, days - 6));
      out.push({
        level: days <= 10 ? 'warn' : 'soft', kind: c.kind,
        text: days <= 0
          ? `${c.label}: já não tens. Repõe assim que puderes.`
          : `${c.label}: dá para cerca de ${days} dias (até ${fmtDate(c.runOut)}). Encomenda até ${fmtDate(orderBy)} para não ficares sem.`,
      });
    }
  }
  for (const p of purchases()) {
    if (p.status !== 'a caminho') continue;
    const late = p.expected && p.expected < iso;
    out.push({
      level: late ? 'soft' : 'info', purchase: p.id,
      text: late
        ? `A encomenda da ${p.store} devia ter chegado a ${fmtDate(p.expected)}. Já chegou? Marca-a como recebida.`
        : `A caminho: encomenda da ${p.store}${p.expected ? `, prevista para ${fmtDate(p.expected, { weekday: 'long', day: 'numeric', month: 'short' })}` : ''}.`,
    });
  }
  // Lembrete fixo, a pedido do Pedro (29/11): nas latas de peixe, cavala em vez de atum por causa do ómega-3
  out.push({ level: 'info', text: 'Latas de peixe: prefere cavala (ou sardinha) a atum. Têm muito mais ómega-3, por um pouco menos de proteína.' });
  const m = monthSpend(iso);
  if (m.budget > 0 && m.food > m.budget) out.push({ level: 'soft', text: `Este mês já gastaste ${fmtNum(m.food)} € em comida e suplementos, acima dos ${fmtNum(m.budget)} € que definiste.` });
  return out;
}

export { STOCK_KINDS, PURCHASE_CATEGORIES };

// ---------- Lista de exercícios com histórico ----------
export function trainedExercises() {
  const map = new Map();
  for (const s of sessions()) {
    for (const e of s.exercises) {
      if (!workSets(e).length) continue;
      const key = EX[e.ex] ? e.ex : null;
      if (!key) continue;
      if (!map.has(key)) map.set(key, { ex: key, last: s.date, count: 0 });
      map.get(key).count++;
    }
  }
  return [...map.values()];
}

// ---------- CSV ----------
export function exportCSV() {
  const rows = [['data', 'hora', 'dia', 'sitio', 'exercicio', 'serie', 'tipo', 'peso_kg', 'reps', 'rpe', 'banda', 'deload', 'reposicao', 'esforco_treino', 'energia']];
  const hhmm = (ms) => (ms ? new Date(ms).toTimeString().slice(0, 5) : '');
  for (const s of sessions().slice().reverse()) {
    for (const e of s.exercises) {
      const name = exInfo(e.ex, e).name;
      let i = 0;
      for (const set of e.sets) {
        if (!set.done) continue;
        i++;
        const c = s.ctx || {};
        const f = s.feedback || {};
        rows.push([s.date, hhmm(set.doneAt), s.day || '', (DAYS[s.day] && DAYS[s.day].place) || '', name, i, set.kind, set.w ?? '', set.reps ?? '', set.rpe ?? '', set.band ?? '', s.deload ? 'sim' : '', c.makeup ? 'sim' : c.extra ? 'extra' : '', f.srpe ?? '', f.energy ?? '']);
      }
    }
  }
  return rows.map((r) => r.map((c) => (/[",;\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : c)).join(',')).join('\n');
}

export { BAND_LEVELS, isoToMs };
