// Progresso, detalhe de exercício e histórico
import { EX, DAYS, MU_STAGES, MILESTONES } from './data.js';
import * as E from './engine.js';
import { put, get } from './store.js';
import { icons, navigate, rerender, toast, header, confirmDialog } from './ui.js';
import { liveChart } from './chart-live.js';
import { goalMeters } from './view-today.js';
import {
  esc, fmtNum, fmt1, fmtSigned, fmtDate, fmtMonthYear, fmtDuration, todayISO, addDays, daysBetween, weekStart, isoToMs, plural,
} from './util.js';

function forecastText(f, label) {
  if (f.status === 'done') return `${label}: o teu 1RM estimado já lá chegou. Falta fazê-lo na barra.`;
  if (f.status === 'few') return `${label}: preciso de mais ${f.needed} ${plural(f.needed, 'semana', 'semanas')} de registos para estimar quando lá chegas.`;
  if (f.status === 'flat') return `${label}: o 1RM estimado não está a subir nas últimas semanas, por isso não dá para prever.`;
  if (f.status === 'far') return `${label}: ao ritmo atual, mais de 2 anos.`;
  return `${label}: ao ritmo atual (${fmtSigned(f.weekly)} kg por semana), por volta de ${fmtMonthYear(f.date)}.`;
}

function calendar() {
  const today = todayISO();
  const start = addDays(weekStart(today), -7 * 15);
  const trained = new Set(E.sessions().map((s) => s.date));
  const ran = new Map();
  for (const r of E.runs()) ran.set(r.date, (ran.get(r.date) || 0) + (r.km || 0));
  const from = E.trackingStart();
  let cells = '';
  for (let w = 0; w < 16; w++) {
    for (let d = 0; d < 7; d++) {
      const iso = addDays(start, w * 7 + d);
      const future = iso > today;
      const t = trained.has(iso);
      const km = ran.get(iso);
      const p = E.planFor(iso);
      const note = E.dayNote(iso);
      const unlogged = note && note.reason === 'nao-registado';
      const off = !t && !unlogged && !future && iso < today && iso >= from && (p === 'supera' || p === 'estadio');
      const madeUp = off && E.weekStatus(iso).days[d].status === 'reposto';
      const miss = off && !madeUp;
      const label = `${fmtDate(iso, { weekday: 'short', day: 'numeric', month: 'short' })}${t || unlogged ? ': treino' : ''}${off ? `: ${madeUp ? 'reposto noutro dia' : iso >= weekStart(today) ? 'por repor' : 'falhado'}${note && note.reason ? ` (${E.reasonLabel(note.reason).toLowerCase()})` : ''}` : ''}${km ? `${t ? ' e' : ':'} ${fmt1(km)} km` : ''}`;
      cells += `<span class="cal-cell ${t || unlogged ? 't' : ''} ${miss ? 'm' : ''} ${km ? 'r' : ''} ${future ? 'f' : ''} ${iso === today ? 'today' : ''}" style="grid-column:${w + 1};grid-row:${d + 1}" title="${esc(label)}"></span>`;
    }
  }
  const last8 = E.sessions().filter((s) => s.date >= addDays(weekStart(today), -49)).length;
  return `<div class="cal" role="img" aria-label="Treinos nas últimas 16 semanas">${cells}</div>
    <div class="cal-legend"><span><i class="cal-cell t"></i> treino</span><span><i class="cal-cell m"></i> falhado</span><span><i class="cal-cell r"></i> corrida</span></div>
    <p class="muted">Média das últimas 8 semanas: ${fmt1(last8 / 8)} treinos por semana.</p>
    ${adherenceBlock()}`;
}

// Cumprimento do plano semana a semana (treinos obrigatórios)
function adherenceBlock() {
  const a = E.adherence(8);
  if (!a.weeks.length) return '';

  const past = a.weeks.filter((w) => addDays(w.week, 6) < todayISO());
  const reasons = Object.entries(a.reasons).sort((x, y) => y[1] - x[1]);
  return `<h3 class="sub-title">Semanas</h3>
    <ul class="adh-list">${a.weeks.slice().reverse().map((w) => `
      <li><span class="adh-week">${esc(fmtDate(w.week))}</span>
        <span class="adh-dots">${Array.from({ length: w.target + w.extra }, (_, i) => `<i class="${i >= w.target ? 'x' : i < w.done ? 'on' : ''}"></i>`).join('')}</span>
        <span class="num">${w.done} de ${w.target}</span>${w.extra ? ` <span class="tag">+${w.extra} extra</span>` : ''}${w.missed.length ? `<span class="muted small">${w.missed.length} ${addDays(w.week, 6) >= todayISO() ? 'por repor' : plural(w.missed.length, 'falhado', 'falhados')}</span>` : ''}</li>`).join('')}</ul>
    <p class="muted small">${past.length ? `Semanas completas: ${past.filter((w) => w.done >= w.target).length} de ${past.length}. ` : ''}${a.missed ? `Treinos falhados nestas semanas: ${a.missed}.` : 'Sem treinos falhados.'}${reasons.length ? ` Motivos: ${reasons.map(([r, n]) => `${E.reasonLabel(r).toLowerCase()} (${n})`).join(', ')}.` : ''}</p>`;
}

// Marcos do muscle-up, com as reps que já fazes em cada um. Carregar num mostra o exercício no gráfico
function milestonesBlock() {
  const m = E.milestoneMap();
  const { best } = E.muPath();
  const stage = MU_STAGES[E.muStage() - 1];
  const chartOf = (x) => x.ex.filter((ex) => MU_EX.includes(ex)).map((ex) => [ex, E.repsCurve(ex).length]).filter(([, n]) => n).sort((a, b) => b[1] - a[1])[0]?.[0];
  return `
    <p class="stage-line"><strong>Fase ${stage.n} de 4: ${esc(stage.name)}.</strong> ${esc(stage.goal)}</p>
    <ul class="milestones">
      ${MILESTONES.map((x) => {
        const s = m[x.id];
        const ex = chartOf(x);
        const part = !s.achieved && !x.bonus ? best[x.id] : 0;
        const text = `<span class="ms-label">${esc(x.label)}${part ? `<span class="ms-part"><span class="meter thin"><span style="width:${(part / x.reps) * 100}%"></span></span>${fmtNum(part)} de ${fmtNum(x.reps)}</span>` : ''}</span>`;
        return `<li class="${s.achieved ? 'ok' : ''} ${x.bonus ? 'bonus' : ''} ${x.goal ? 'goal-ms' : ''}">
          <span class="ms-check">${s.achieved ? icons.check : ''}</span>
          ${ex ? `<button class="ms-open" data-show="${ex}" aria-label="${esc(x.label)}: ver no gráfico">${text}${icons.progress}</button>` : text}
          ${s.achieved
            ? `<span class="ms-date muted">${s.date ? esc(fmtDate(s.date)) : ''}${s.how === 'marcado à mão' ? ' (à mão)' : ''}</span>`
            : `<button class="link small" data-ms="${x.id}">Marcar</button>`}
        </li>`;
      }).join('')}
    </ul>
    <p class="muted small">Os marcos ficam cumpridos sozinhos quando registas as reps num treino. Carrega num para veres o exercício no gráfico.</p>`;
}

// As melhores séries que já fizeste e, ao lado, o que deves conseguir hoje com as mesmas reps.
// Cada linha é uma série a sério: a mesma nunca aparece em duas linhas
function benchRecords() {
  const now = E.currentBenchE1RM();
  const rows = E.benchRecords().map((r) => {
    const can = E.roundW('bench', now * E.pct(r.reps, 10));
    const more = can - r.w;
    const set = (w) => `<span class="num">${fmtNum(w)} kg × ${fmtNum(r.reps)}</span>`;
    return `<tr><td>${r.sessionId ? `<a href="#/sessao/${r.sessionId}">${set(r.w)}<small class="link">${esc(shortDate(r.date))}</small></a>` : `${set(r.w)}<small>${r.date ? `${esc(shortDate(r.date))}, ` : ''}ponto de partida</small>`}</td>
      <td>${set(can)}<small>${more ? `${signed(more)} kg` : 'o mesmo peso'}</small></td></tr>`;
  });
  return `<table class="table rec"><thead><tr><th>Já fizeste</th><th>Hoje deves conseguir</th></tr></thead><tbody>${rows.join('')}</tbody></table>
    <p class="muted small">Estimativa a partir do teu 1RM, para uma série a dar tudo e ainda fresco.</p>`;
}

// Objetivo: ombros largos (perímetro, relação com a cintura e trabalho de ombro lateral)
function shouldersPanel() {
  const ss = E.shoulderStats();
  const weeks = E.sideDeltSets(4);
  const done = weeks.filter((w) => w.sets > 0);
  const avg = done.length ? done.reduce((a, w) => a + w.sets, 0) / done.length : 0;
  const lats = E.SIDE_DELT_EX.map((ex) => E.exerciseHistory(ex).map((h) => ({ ...h, ex }))).flat().sort((a, b) => a.date.localeCompare(b.date));
  const lastLat = lats.length ? lats[lats.length - 1] : null;
  const latName = { lateral_raise: 'dumbbells, peso de cada halter', lateral_machine: 'machine', lateral_cable: 'cable' };
  const bits = [];
  if (ss) {
    bits.push(`<div class="stat"><span class="num big2">${fmt1(ss.last.cm)} cm</span><span class="muted">perímetro${ss.change !== null ? `, ${ss.change >= 0 ? '+' : ''}${fmt1(ss.change)} cm desde ${esc(fmtDate(ss.first.date))}` : ''}</span></div>`);
    if (ss.ratio) bits.push(`<div class="stat"><span class="num big2">${fmtNum(Math.round(ss.ratio * 100) / 100)}</span><span class="muted">ombros ÷ cintura${ss.ratioFirst ? ` (era ${fmtNum(Math.round(ss.ratioFirst * 100) / 100)})` : ''}</span></div>`);
  }
  bits.push(`<div class="stat"><span class="num big2">${fmtNum(Math.round(avg * 10) / 10)}</span><span class="muted">séries de ombro lateral por semana</span></div>`);
  return `<section class="panel">
    <h2 class="panel-title">Ombros largos</h2>
    <div class="stats-row">${bits.join('')}</div>
    ${lastLat && lastLat.maxW ? `<p class="muted small">Lateral raises no último treino (${esc(fmtDate(lastLat.date))}): ${fmtNum(lastLat.maxW)} kg (${latName[lastLat.ex]}).</p>` : ''}
    <p class="muted small">${ss ? 'Mede os ombros uma vez por mês, em Corpo.' : 'Mede o perímetro dos ombros em Corpo quando tiveres a fita: é o ponto de partida.'} Com o A e o B fazes 7 séries de ombro lateral por semana, 10 se fizeres o C.</p>
  </section>`;
}

// ---------- O que os gráficos mostram ----------
// Cada vista diz ao gráfico (chart-live.js) que linhas, pontos e objetivos desenhar, e o que escrever por cima para cada treino.
// Os treinos de deload aparecem assinalados mas nunca entram nas linhas: são leves de propósito e pareciam uma queda
const kgReps = (s) => `${fmtNum(s.w)} kg × ${fmtNum(s.reps)}${s.rpe ? ` @${fmtNum(s.rpe)}` : ''}`;
const dayName = (iso) => fmtDate(iso, { weekday: 'short', day: 'numeric', month: 'short' }).replace('.', '');
const byX = (a, b) => a.x - b.x;
const signed = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmtNum(Math.abs(n))}`;
const capital = (t) => t.replace(/^./, (c) => c.toUpperCase());
// Data curta, com o ano se não for deste ano
const shortDate = (iso) => fmtDate(iso, iso.slice(0, 4) === todayISO().slice(0, 4) ? undefined : { day: 'numeric', month: 'numeric', year: 'numeric' });
// O ponto que valia no princípio do intervalo escolhido (ou o primeiro de todos)
const startOf = (list, since) => (since && list.findLast((p) => p.x <= since.x)) || list[0];
const sessionLink = (p) => (p.sessionId ? `#/sessao/${p.sessionId}` : '');
const deloadLegend = (light) => (light.length ? [{ kind: 'span', text: 'deload' }] : []);

function bench1RM() {
  const curve = E.benchCurve();
  const light = E.benchHistory().filter((p) => p.deload);
  const now = E.currentBenchE1RM();
  const today = isoToMs(todayISO());
  const lastOf = new Map(); // o 1RM no fim de cada dia
  for (const p of curve) lastOf.set(isoToMs(p.date), p.now);
  const line = [...lastOf].map(([x, y]) => ({ x, y }));
  const end = line[line.length - 1];
  if (end && end.x < today) line.push({ x: today, y: end.y }); // desde o último treino, o 1RM é o mesmo
  const real = curve.filter((p) => !p.baseline);
  const items = [
    ...real.map((p) => ({ x: isoToMs(p.date), p, marks: [{ y: p.now, color: 'var(--blue)' }] })),
    ...light.map((p) => ({ x: isoToMs(p.date), p, marks: [] })),
  ].sort(byX);
  const f = E.forecast(100);
  const from = curve[0];
  return {
    label: '1RM estimado no bench press ao longo do tempo',
    color: 'var(--blue)',
    series: [
      { kind: 'line', color: 'var(--blue)', area: true, points: line },
      { kind: 'dots', color: 'var(--blue)', soft: true, points: real.map((p) => ({ x: isoToMs(p.date), y: p.e1rm })) },
    ],
    items,
    goals: [{ y: 100, name: '100 kg × 1' }, { y: E.TARGET_80x6, name: '80 kg × 6' }],
    spans: E.deloadSpans(),
    future: f.status === 'ok' && end ? { x0: today, y0: end.y, x1: f.date, y1: 100, color: 'var(--blue)' } : null,
    legend: [{ kind: 'line', color: 'var(--blue)', text: '1RM estimado (o melhor dos últimos 5 treinos)' }, { kind: 'dot', color: 'var(--blue)', text: 'cada treino' }, ...deloadLegend(light)],
    yFmt: fmtNum,
    empty: 'O gráfico começa com o primeiro treino de bench press.',
    read(i, since) {
      const kg = (v) => [{ text: fmt1(v), unit: ' kg' }];
      if (i === null) {
        const gap = end ? daysBetween(curve[curve.length - 1].date, todayISO()) : 0;
        return {
          label: '1RM estimado hoje', values: kg(now),
          note: gap > 10 ? `Não fazes bench press há ${gap} dias, por isso a app conta com um pouco menos.` : real.length ? `${fmtSigned(now - startOf(line, since).y)} kg ${since ? since.text : `desde ${shortDate(from.date)}`}.` : '',
        };
      }
      const { p } = items[i];
      if (p.deload) {
        const at = line[Math.max(0, line.findLastIndex((q) => q.x <= items[i].x))];
        return { label: `1RM estimado a ${shortDate(p.date)}`, values: kg(at ? at.y : now), note: `Deload: ${kgReps(p.bestSet)}, leve de propósito. Não conta para o 1RM.`, href: sessionLink(p) };
      }
      const record = p.e1rm > p.now - 0.01 && curve.every((q) => q.date >= p.date || q.e1rm < p.e1rm);
      return {
        label: `1RM estimado a ${shortDate(p.date)}`, values: kg(p.now), href: sessionLink(p),
        note: `Nesse treino: ${kgReps(p.bestSet)}${record ? '. Foi o teu melhor até aí.' : `, que dá ${fmt1(p.e1rm)} kg.`}`,
      };
    },
  };
}

function benchWeights() {
  const { heavy, volume } = E.benchLoads();
  const kinds = [
    { name: 'Dia pesado', color: 'var(--blue)', list: heavy },
    { name: 'Dia de volume', color: 'var(--amber)', list: volume },
  ].filter((k) => k.list.length);
  const light = E.benchHistory().filter((p) => p.deload);
  const days = new Map(); // o mesmo treino pode ter as duas séries (a tentativa pesada que passou para o dia de volume)
  for (const k of kinds) k.list.forEach((p, n) => days.set(p.date, [...(days.get(p.date) || []), { k, p, before: k.list[n - 1] }]));
  const items = [
    ...[...days].map(([date, sets]) => ({ x: isoToMs(date), date, sets, marks: sets.map(({ k, p }) => ({ y: p.set.w, color: k.color })) })),
    ...light.map((p) => ({ x: isoToMs(p.date), date: p.date, light: p, marks: [] })),
  ].sort(byX);
  const value = (s) => ({ text: fmtNum(s.w), unit: ` kg × ${fmtNum(s.reps)}` });
  const change = ({ k, p, before }) => {
    if (!before) return '';
    const kg = p.set.w - before.set.w;
    const reps = p.set.reps - before.set.reps;
    const than = `no ${k.name.toLowerCase()} anterior`;
    return kg ? `${signed(kg)} kg do que ${than}.` : reps ? `Mesmo peso do que ${than}, ${signed(reps)} ${plural(Math.abs(reps), 'rep', 'reps')}.` : `Igual ao ${k.name.toLowerCase()} anterior.`;
  };
  return {
    label: 'Peso na barra no bench press, no dia pesado e no dia de volume',
    color: 'var(--blue)',
    series: kinds.map((k) => ({ kind: 'line', dots: true, color: k.color, points: k.list.map((p) => ({ x: isoToMs(p.date), y: p.set.w })) })),
    items,
    goals: [{ y: 100, name: '100 kg × 1' }, { y: 80, name: '80 kg × 6' }],
    spans: E.deloadSpans(),
    legend: [...kinds.map((k) => ({ kind: 'line', color: k.color, text: k.name.toLowerCase() })), ...deloadLegend(light)],
    yFmt: fmtNum,
    empty: 'O gráfico começa com o primeiro treino de bench press.',
    read(i, since) {
      if (i === null) {
        const up = kinds.filter((k) => k.list.length > 1).map((k) => {
          const start = startOf(k.list.map((p) => ({ x: isoToMs(p.date), w: p.set.w })), since);
          return `${signed(k.list[k.list.length - 1].set.w - start.w)} kg no ${k.name.toLowerCase()}`;
        });
        return {
          label: 'A série mais pesada do último treino', values: kinds.map((k) => ({ ...value(k.list[k.list.length - 1].set), name: k.name, color: k.color })),
          note: up.length ? `${capital(since ? since.text : `desde ${shortDate(items[0].date)}`)}: ${up.join(' e ')}.` : '',
        };
      }
      const { date, sets, light: p } = items[i];
      if (p) return { label: `Deload, ${dayName(date)}`, values: [value(p.bestSet)], note: 'Leve de propósito. Não entra nas linhas.', href: sessionLink(p) };
      if (sets.length > 1) return { label: capital(dayName(date)), values: sets.map((x) => ({ ...value(x.p.set), name: x.k.name, color: x.k.color })), href: sessionLink(sets[0].p) };
      const [x] = sets;
      return { label: `${x.k.name}, ${dayName(date)}`, values: [value(x.p.set)], href: sessionLink(x.p), note: `${x.p.set.rpe ? `RPE ${fmtNum(x.p.set.rpe)}. ` : ''}${change(x)}`.trim() };
    },
  };
}

function muRoad() {
  const { steps, share } = E.muPath();
  const m = E.milestoneMap();
  const core = MILESTONES.filter((x) => !x.bonus);
  const done = core.filter((x) => m[x.id].achieved).length;
  const pc = (v) => Math.round(v * 100);
  const lastOf = new Map();
  for (const s of steps) lastOf.set(isoToMs(s.date), pc(s.share));
  const line = [...lastOf].map(([x, y]) => ({ x, y }));
  const today = isoToMs(todayISO());
  if (line[line.length - 1].x < today) line.push({ x: today, y: line[line.length - 1].y });
  const real = steps.filter((s) => !s.start);
  const items = real.map((s, i) => ({ x: isoToMs(s.date), s, gain: pc(s.share) - pc(i ? real[i - 1].share : steps[0].share), marks: [{ y: pc(s.share), color: 'var(--green)' }] }));
  return {
    label: 'Caminho para o primeiro muscle-up, em percentagem',
    color: 'var(--green)',
    series: [
      { kind: 'step', color: 'var(--green)', area: true, points: line },
      { kind: 'dots', color: 'var(--green)', points: items.filter((i) => i.s.gains.length).map((i) => ({ x: i.x, y: pc(i.s.share) })) },
    ],
    items,
    goals: [{ y: 100, name: 'Primeiro muscle-up' }],
    spans: E.deloadSpans(),
    legend: [{ kind: 'line', color: 'var(--green)', text: 'o teu melhor em cada marco' }, { kind: 'dot', color: 'var(--green)', text: 'treino em que melhoraste' }],
    yFix: [0, 106],
    minStep: 10,
    yFmt: (v) => `${v}%`,
    empty: 'O gráfico começa com o primeiro treino no Estádio.',
    read(i, since) {
      if (i === null) {
        const up = pc(share) - startOf(line, since).y;
        return {
          label: 'Caminho para o primeiro muscle-up', values: [{ text: `${pc(share)}`, unit: '%' }],
          note: m.mu1.achieved ? 'Objetivo cumprido.' : since ? `${up ? `+${up}%` : 'Sem mudanças'} ${since.text}. ${done} de ${core.length} marcos cumpridos.` : `${done} de ${core.length} marcos cumpridos. Nos outros contam as reps que já fazes.`,
        };
      }
      const { s, gain } = items[i];
      const what = s.gains.map((x) => `${fmtNum(x.to)} de ${x.label}`).join(' e ');
      return {
        label: `Caminho feito a ${shortDate(s.date)}`, values: [{ text: `${pc(s.share)}`, unit: '%' }], href: sessionLink(s),
        note: s.hand ? 'Marco assinalado à mão.' : s.gains.length ? `+${gain}%: ${what}.` : 'Nesse treino não houve um novo melhor nos marcos.',
      };
    },
  };
}

// Reps (ou segundos) de um exercício sem peso, com a linha do marco do muscle-up a que pertence
function repsView(ex) {
  const info = EX[ex];
  const hold = info.kind === 'hold';
  const unit = hold ? ' s' : ' reps';
  const all = E.repsCurve(ex);
  const pts = all.filter((p) => !p.deload);
  const light = all.filter((p) => p.deload);
  const m = E.milestoneMap();
  // Os slow eccentrics também contam para os 10 pull-ups, mas não é neles que o marco se tenta
  const marks = MILESTONES.filter((x) => x.ex.includes(ex) && (!x.bonus || m.mu1.achieved) && !['pullup_slow', 'weighted_pullup'].includes(ex));
  const color = 'var(--green)';
  const plain = pts.filter((p) => p.plain).map((p) => ({ x: isoToMs(p.date), y: p.plain.reps }));
  const band = pts.filter((p) => p.band).map((p) => ({ x: isoToMs(p.date), y: p.band.reps }));
  const items = all.map((p) => ({
    x: isoToMs(p.date), p,
    marks: p.deload ? [] : [...(p.plain ? [{ y: p.plain.reps, color }] : []), ...(p.band ? [{ y: p.band.reps, color: 'var(--steel)' }] : [])],
  }));
  const bandText = (s) => `com elástico${s.bandKg ? ` de ${fmtNum(s.bandKg)} kg` : s.band ? ` de ${s.band}` : ''}`;
  const best = pts.filter((p) => p.plain).reduce((a, p) => (!a || p.plain.reps > a.plain.reps ? p : a), null);
  const bestBand = pts.filter((p) => p.band).reduce((a, p) => (!a || p.band.reps > a.band.reps ? p : a), null);
  return {
    label: `${info.name}: ${hold ? 'segundos' : 'reps'} na melhor série de cada treino`,
    color,
    series: [
      { kind: 'line', dots: true, color: 'var(--steel)', ring: true, points: band },
      { kind: 'line', dots: true, color, area: !band.length, points: plain },
    ].filter((s) => s.points.length),
    items,
    goals: marks.map((x) => ({ y: x.reps, name: `Marco: ${fmtNum(x.reps)}${unit}` })),
    spans: E.deloadSpans(),
    legend: [...(plain.length ? [{ kind: 'line', color, text: band.length ? 'sem elástico' : `melhor série de cada treino` }] : []), ...(band.length ? [{ kind: 'ring', color: 'var(--steel)', text: 'com elástico' }] : []), ...deloadLegend(light)],
    yFmt: fmtNum,
    floor: 0,
    zero: true,
    minStep: 1,
    minSpan: hold ? 10 : 4,
    empty: 'Ainda sem registos.',
    read(i) {
      if (i === null) {
        const goal = marks.find((x) => !m[x.id].achieved) || marks[marks.length - 1];
        const top = best || bestBand;
        return {
          label: `${info.name}: o teu melhor`,
          values: top ? [{ text: fmtNum((best ? top.plain : top.band).reps), unit: best ? unit : `${unit} ${bandText(top.band)}` }] : [{ text: '—' }],
          note: [best && !best.plain.reps ? `Já tentaste em ${pts.length} ${plural(pts.length, 'treino', 'treinos')}.` : top ? `Numa série, a ${shortDate(top.date)}.` : '',
            goal ? (m[goal.id].achieved ? 'Marco cumprido.' : `Marco: ${goal.label}${goal.maxRpe ? `, até RPE ${goal.maxRpe}` : ''}.`) : ''].filter(Boolean).join(' '),
        };
      }
      const { p } = items[i];
      const rpe = (s) => (s.rpe ? `RPE ${fmtNum(s.rpe)}` : '');
      const both = p.plain && p.band;
      const values = [...(p.plain ? [{ text: fmtNum(p.plain.reps), unit, ...(both ? { name: 'Sem elástico', color } : {}) }] : []),
        ...(p.band ? [{ text: fmtNum(p.band.reps), unit, ...(both ? { name: capital(bandText(p.band)), color: 'var(--steel)' } : {}) }] : [])];
      return {
        label: `${info.name}, ${dayName(p.date)}`, values, href: sessionLink(p),
        note: [!both && p.band ? `${capital(bandText(p.band))}.` : '', p.deload ? 'Deload: leve de propósito, não entra na linha.' : '', p.plain && !p.plain.reps ? 'Tentativas que ainda não subiram.' : '', p.plain && rpe(p.plain) ? `${rpe(p.plain)}.` : p.band && rpe(p.band) ? `${rpe(p.band)}.` : ''].filter(Boolean).join(' '),
      };
    },
  };
}

// Exercícios com peso: o 1RM estimado (nos pull-ups com peso, o peso extra) ou a série mais pesada de cada treino
function weightView(ex, what) {
  const info = EX[ex];
  const extra = info.kind === 'weighted_bw';
  const all = E.exerciseHistory(ex).filter((h) => (what === 'rm' ? h.e1rm : h.maxW));
  const yOf = (h) => (what === 'w' ? h.maxW : extra ? h.e1rm - E.bodyweightAt(h.date) : h.e1rm);
  const pts = all.filter((h) => !h.deload);
  const light = all.filter((h) => h.deload);
  const color = 'var(--blue)';
  const val = (v) => ({ text: `${extra ? '+' : ''}${what === 'w' ? fmtNum(v) : fmt1(v)}`, unit: ' kg' });
  const setOf = (s) => (extra ? `${s.w ? `+${fmtNum(s.w)} kg × ` : ''}${fmtNum(s.reps)}${s.rpe ? ` @${fmtNum(s.rpe)}` : ''}` : kgReps(s));
  const best = pts.reduce((a, h) => (!a || yOf(h) > yOf(a) ? h : a), null);
  const name = what === 'w' ? 'Peso mais alto' : extra ? 'Peso extra para 1 rep' : '1RM estimado';
  const items = all.map((h) => ({ x: isoToMs(h.date), h, marks: h.deload ? [] : [{ y: yOf(h), color }] }));
  return {
    label: `${info.name}: ${name.toLowerCase()} em cada treino`,
    color,
    series: [{ kind: 'line', dots: true, area: true, color, points: pts.map((h) => ({ x: isoToMs(h.date), y: yOf(h) })) }],
    items,
    spans: E.deloadSpans(),
    legend: light.length ? [{ kind: 'line', color, text: 'cada treino' }, ...deloadLegend(light)] : [],
    yFmt: (v) => `${extra ? '+' : ''}${fmtNum(v)}`,
    floor: 0,
    empty: 'Ainda sem registos.',
    read(i) {
      if (i === null) return { label: `${name}: o teu melhor`, values: best ? [val(yOf(best))] : [{ text: '—' }], note: best ? `A ${shortDate(best.date)}${what === 'rm' ? `, com ${setOf(best.bestSet)}` : ''}.` : '' };
      const { h } = items[i];
      return {
        label: `${name}, ${dayName(h.date)}`, values: [val(yOf(h))], href: sessionLink(h),
        note: [what === 'rm' ? `Melhor série: ${setOf(h.bestSet)}.` : '', h.deload ? 'Deload: leve de propósito, não entra na linha.' : ''].filter(Boolean).join(' '),
      };
    },
  };
}

const benchViews = () => [{ id: 'rm', name: '1RM estimado', data: bench1RM }, { id: 'peso', name: 'Peso na barra', data: benchWeights }];

// Vistas de um exercício qualquer
function exerciseViews(ex) {
  if (ex === 'bench') return benchViews();
  const { kind } = EX[ex];
  if (['bodyweight', 'band', 'hold'].includes(kind)) return [{ id: 'reps', name: kind === 'hold' ? 'Segundos' : 'Reps', data: () => repsView(ex) }];
  return [{ id: 'rm', name: kind === 'weighted_bw' ? 'Peso extra para 1 rep' : '1RM estimado', data: () => weightView(ex, 'rm') }, { id: 'w', name: 'Peso mais alto', data: () => weightView(ex, 'w') }];
}

// Muscle-up: o caminho todo e, a seguir, os exercícios que lá levam (só os que já fizeste)
const MU_EX = ['explosive_pull', 'c2b', 'sbd', 'mu_negative', 'waist_pull', 'mu_band', 'muscle_up', 'pullup', 'weighted_pullup', 'false_grip_hang', 'hollow_pull', 'pullup_slow'];
const muViews = () => [
  { id: 'caminho', name: 'Caminho', data: muRoad },
  ...MU_EX.filter((ex) => E.repsCurve(ex).length).map((ex) => ({ id: ex, name: EX[ex].name, data: exerciseViews(ex)[0].data })),
];

// ---------- Separador Progresso ----------
const TABS = [['bench', 'Bench press'], ['mu', 'Muscle-up'], ['geral', 'Geral']];
let tab = 'bench';
try { tab = localStorage.getItem('forja.progresso') || tab; } catch (e) { /* sem armazenamento: começa no bench press */ }

export function renderProgress(root) {
  if (!TABS.some(([id]) => id === tab)) tab = 'bench';
  root.innerHTML = `
    ${header('Progresso')}
    <div class="seg prog-tabs" role="tablist" aria-label="Progresso em">${TABS.map(([id, name]) => `<button class="seg-btn ${id === tab ? 'on' : ''}" role="tab" aria-selected="${id === tab}" data-tab="${id}">${name}</button>`).join('')}</div>
    ${{ bench: benchTab, mu: muTab, geral: generalTab }[tab]()}`;

  const box = root.querySelector('[data-live]');
  const chart = box && liveChart(box, tab === 'bench'
    ? { key: 'bench', views: benchViews() }
    : { key: 'mu', views: muViews(), onView: markRow });
  // No Muscle-up, a linha do marco que está no gráfico fica assinalada
  function markRow(v) {
    root.querySelectorAll('[data-show]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.show === v));
  }
  if (chart && tab === 'mu') markRow(chart.view());

  root.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-tab]');
    if (t) {
      tab = t.dataset.tab;
      try { localStorage.setItem('forja.progresso', tab); } catch (err) { /* só não fica lembrado */ }
      rerender();
      return;
    }
    const show = e.target.closest('[data-show]');
    if (show) {
      chart.setView(show.dataset.show);
      markRow(show.dataset.show);
      box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      return;
    }
    const ms = e.target.closest('[data-ms]');
    if (ms) {
      const x = MILESTONES.find((m) => m.id === ms.dataset.ms);
      const ok = await confirmDialog(`Marcar "${x.label}" como cumprido?`, { ok: 'Marcar' });
      if (ok) {
        put('milestones', x.id, { id: x.id, achieved: true, date: todayISO() });
        toast('Marco cumprido');
        rerender();
      }
    }
  });
}

function benchTab() {
  return `<section class="panel" data-live></section>
    <div class="two-col">
      <section class="panel">
        <h2 class="panel-title">Objetivos</h2>
        ${goalMeters(E.goals().filter((g) => g.id !== 'mu'))}
        <div class="forecast">
          <p>${esc(forecastText(E.forecast(E.TARGET_80x6), '80 × 6'))}</p>
          <p>${esc(forecastText(E.forecast(100), '100 kg'))}</p>
          <p class="muted small">Estimativa grosseira: assume que continuas ao ritmo das últimas semanas, o que raramente é linear.</p>
        </div>
      </section>
      <section class="panel">
        <h2 class="panel-title">Recordes</h2>
        ${benchRecords()}
        <p><a class="link" href="#/exercicio/bench">Ver todos os treinos de bench press</a></p>
      </section>
    </div>`;
}

function muTab() {
  return `<section class="panel" data-live></section>
    <section class="panel">
      <h2 class="panel-title">Marcos</h2>
      ${milestonesBlock()}
    </section>`;
}

function generalTab() {
  const trained = E.trainedExercises().sort((a, b) => b.last.localeCompare(a.last));
  return `<div class="two-col">
      <section class="panel">
        <h2 class="panel-title">Consistência</h2>
        ${calendar()}
      </section>
      ${shouldersPanel()}
    </div>
    <section class="panel">
      <h2 class="panel-title">Exercícios</h2>
      ${trained.length
        ? `<ul class="link-list">${trained.map((t) => `<li><a href="#/exercicio/${t.ex}"><span>${esc(EX[t.ex].name)}</span><span class="muted">${t.count} ${plural(t.count, 'treino', 'treinos')}</span>${icons.chevron}</a></li>`).join('')}</ul>`
        : '<p class="muted">Os exercícios aparecem aqui depois do primeiro treino.</p>'}
    </section>`;
}

// ---------- Exercício ----------
export function renderExercise(root, { id }) {
  const info = EX[id];
  if (!info) return navigate('#/progresso');
  const hist = E.exerciseHistory(id);
  const loadBased = info.kind !== 'bodyweight' && info.kind !== 'band' && info.kind !== 'hold';
  const fmtSet = (s) => {
    if (!s) return '';
    if (info.kind === 'weighted_bw') return `${s.w ? '+' + fmtNum(s.w) + ' kg × ' : ''}${fmtNum(s.reps)}`;
    if (info.kind === 'band') return `banda ${s.band || ''} × ${fmtNum(s.reps)}`;
    if (info.kind === 'bodyweight') return `${fmtNum(s.reps)} reps`;
    if (info.kind === 'hold') return `${fmtNum(s.reps)} s`;
    return `${fmtNum(s.w)} × ${fmtNum(s.reps)}${s.rpe ? ' @' + fmtNum(s.rpe) : ''}`;
  };
  root.innerHTML = `
    ${header(info.name, { back: '#/progresso', sub: info.note || '' })}
    <section class="panel" data-live></section>
    <section class="panel">
      <h2 class="panel-title">Técnica</h2>
      <ul class="cues">${(info.cues || []).map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
    </section>
    <section class="panel">
      <h2 class="panel-title">Treinos</h2>
      ${hist.length ? `<table class="table"><thead><tr><th>Data</th><th>Melhor série</th><th>Séries</th></tr></thead><tbody>
        ${hist.slice().reverse().map((h) => `<tr data-href="#/sessao/${h.sessionId}"><td>${esc(fmtDate(h.date))}</td><td class="num">${esc(fmtSet(loadBased ? h.bestSet : h.maxRepsSet))}</td><td class="num">${h.sets}${h.deload ? ' <span class="muted">(deload)</span>' : ''}</td></tr>`).join('')}
      </tbody></table>` : '<p class="muted">Ainda sem registos.</p>'}
    </section>`;
  liveChart(root.querySelector('[data-live]'), { key: `ex ${id}`, views: exerciseViews(id) });
  root.addEventListener('click', (e) => {
    const tr = e.target.closest('[data-href]');
    if (tr) navigate(tr.dataset.href);
  });
}

// ---------- Histórico ----------
function sessionHighlight(s) {
  const bench = s.exercises.find((e) => ['bench', 'bench_paused', 'bench_close'].includes(e.ex) && E.workSets(e).length);
  if (bench) {
    const ws = E.workSets(bench);
    const top = ws.find((x) => x.kind === 'top') || ws.reduce((a, x) => ((x.w || 0) > (a.w || 0) ? x : a), ws[0]);
    if (top) return `${E.exInfo(bench.ex).name} ${fmtNum(top.w)} × ${fmtNum(top.reps)}`;
  }
  const mu = s.exercises.find((e) => e.ex === 'muscle_up');
  if (mu) return `Muscle-up: ${Math.max(...E.workSets(mu).map((x) => x.reps))} reps`;
  return `${s.exercises.length} exercícios`;
}

export function renderHistory(root) {
  const ss = E.sessions();
  if (!ss.length) {
    root.innerHTML = `${header('Histórico')}<section class="empty"><p>Ainda não há treinos guardados. O primeiro começa no ecrã Hoje.</p><a class="btn primary" href="#/hoje">Ir para Hoje</a></section>`;
    return;
  }
  const groups = new Map();
  for (const s of ss) {
    const k = s.date.slice(0, 7);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(s);
  }
  let html = header('Histórico', { sub: `${ss.length} ${plural(ss.length, 'treino', 'treinos')}` });
  for (const [k, list] of groups) {
    html += `<section class="panel"><h2 class="panel-title">${esc(fmtMonthYear(isoToMs(k + '-01')))}</h2><ul class="hist-list">`;
    for (const s of list) {
      const tpl = DAYS[s.day];
      html += `<li><a href="#/sessao/${s.id}">
        <span class="hist-date"><span class="num">${s.date.slice(8)}</span><small>${esc(fmtDate(s.date, { weekday: 'short' }))}</small></span>
        <span class="hist-main"><b>${esc(E.dayTitle(s.day))}${s.deload ? ' <span class="tag">deload</span>' : ''}</b><span class="muted">${esc(sessionHighlight(s))}</span></span>
        <span class="muted small">${fmtDuration(s.duration || s.finishedAt - s.startedAt)}</span>
      </a></li>`;
    }
    html += `</ul></section>`;
  }
  root.innerHTML = html;
}
