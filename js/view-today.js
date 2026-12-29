// Ecrã "Hoje" e configuração inicial
import { DAYS, PLACES, MU_STAGES, MISS_REASONS, WEEKDAYS, RECOVERY } from './data.js';
import * as E from './engine.js';
import { local, put, get, setSettings, persistLocal, remove, syncNow } from './store.js';
import { icons, navigate, rerender, toast, header, segmented, requestWakeLock, modal, confirmDialog, stopRest, releaseWakeLock, applyPendingUpdate } from './ui.js';
import { barbellSVG, platesFor, plateText } from './plates.js';
import { proteinBlock, bindProtein } from './protein.js';
import { setLine, sessionMeta, attemptNote } from './view-workout.js';
import { mealsPanel, bindMeals, logDay, daySwitch, dayWord, cavalaWeek } from './meals.js';
import { esc, fmtNum, fmt1, fmtDateLong, fmtDate, todayISO, parseNum, weekStart, weekday, fmtDuration, plural, addDays, now } from './util.js';

const PLACE_NAME = { supera: 'Supera', estadio: 'Estádio' };

function weekdayName(iso) {
  return WEEKDAYS[weekday(iso)].toLowerCase();
}

const capital = (t) => t.replace(/^./, (c) => c.toUpperCase());
const dayName = (day) => DAYS[day].label; // "Supera B", "Estádio 1"
// "hoje", "amanhã (sábado)", "no domingo", "na quinta"
function when(iso) {
  const today = todayISO();
  return iso === today ? 'hoje' : iso === addDays(today, 1) ? `amanhã (${weekdayName(iso)})` : `${[0, 6].includes(weekday(iso)) ? 'no' : 'na'} ${weekdayName(iso)}`;
}
const forDay = (iso) => when(iso).replace(/^n[oa] /, ''); // "fica para quinta", "fica para amanhã (sábado)"
const listOf = (a, word) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} ${word} ${a[a.length - 1]}` : a[0] || '');

// Escolha do motivo de uma falta (guardado em days/<data>)
async function askReason(iso, { skip = false } = {}) {
  const p = E.planFor(iso);
  const res = await modal({
    title: skip ? 'Hoje não dá para treinar' : `Treino de ${weekdayName(iso)} (${PLACE_NAME[p] || ''})`,
    body: `<p>${skip ? 'Fica registado. ' : ''}O que aconteceu?</p>
      <div class="chips reason-chips">${MISS_REASONS.map((r) => `<button class="chip" data-reason="${r.value}">${esc(r.label)}</button>`).join('')}
      ${skip ? '' : '<button class="chip" data-reason="nao-registado">Treinei mas não registei</button>'}</div>
      <label class="field"><span>Nota (opcional)</span><input class="input" data-note maxlength="200" placeholder="${skip ? 'Ex.: reunião até tarde' : 'Ex.: estava com dor no pulso'}"></label>`,
    actions: [{ label: 'Cancelar', value: null }],
    autofocus: false,
    onMount: (wrap, done) => {
      wrap.addEventListener('click', (e) => {
        const b = e.target.closest('[data-reason]');
        if (b) done({ reason: b.dataset.reason, note: wrap.querySelector('[data-note]').value.trim() });
      });
    },
  });
  if (!res) return false;
  put('days', iso, {
    date: iso, plan: p, reason: res.reason, note: res.note || '', missed: res.reason !== 'nao-registado', skip, decidedAt: now(),
    decidedBefore: skip, weekdayName: weekdayName(iso),
  });
  return true;
}

let chosenDay = null;
let chosenPlace = null;
let editBw = null; // dia cujo peso estás a corrigir
export function resetChosenDay() {
  chosenDay = null;
  chosenPlace = null;
}

const BENCH_FAMILY = ['bench', 'bench_paused', 'bench_close'];

export function weightSummary(entry) {
  const info = E.exInfo(entry.ex, entry);
  const work = entry.sets.filter((s) => s.kind !== 'warm');
  if (info.kind === 'bodyweight') return 'peso corporal';
  if (info.kind === 'hold') return 'pendurado na barra';
  if (info.kind === 'band') return `banda ${(work[0] && work[0].band) || 'média'}`;
  const ws = [...new Set(work.map((s) => s.w))];
  if (!ws.length || ws.every((w) => w === null || w === undefined)) return 'escolhe o peso';
  const each = info.kind === 'dumbbell' ? ' cada' : '';
  const f = (w) => (info.kind === 'weighted_bw' ? (w ? `+${fmtNum(w)} kg` : 'sem peso extra') : `${fmtNum(w)} kg${each}`);
  if (entry.mode === 'top_backoff' && work.length > 1 && work[0].w !== work[1].w) return `${f(work[0].w)}, depois ${f(work[1].w)}`;
  return ws.length === 1 ? f(ws[0]) : ws.map(f).join(' / ');
}

export function goalMeters(goals, compact = false) {
  return `<div class="goals ${compact ? 'compact' : ''}">${goals
    .map((g) => `
      <div class="goal goal-${g.color} ${g.done ? 'is-done' : ''}">
        <div class="goal-top"><span class="goal-title">${esc(g.title)}</span><span class="goal-big num">${esc(g.big)}</span></div>
        <div class="meter" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(g.progress * 100)}" aria-label="${esc(g.title)}"><span style="width:${Math.max(2, g.progress * 100)}%"></span></div>
        ${compact ? '' : `<p class="goal-detail">${esc(g.detail)}</p>`}
      </div>`)
    .join('')}</div>`;
}

// Recuperação ativa: o que fazer em casa e no gym, cada um com o seu botão para marcar
function recoveryOptions(iso) {
  const done = E.habitsFor(iso).recovery;
  return RECOVERY.options.map((o) => `<div class="rec-opt">
      <strong>${o.label}</strong>
      <button class="toggle ${done === o.id ? 'on' : ''}" data-act="recovery" data-v="${o.id}" aria-pressed="${done === o.id}" aria-label="Recuperação ativa, ${o.label.toLowerCase()}">${done === o.id ? `${icons.check} Feita` : 'Marcar como feita'}</button>
      <ul>${o.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
    </div>`).join('');
}

// Já fez as recuperações ativas desta semana (sem contar a de hoje)
const recoveredEnough = (today) => { const days = E.recoveryDays(today); return days.length >= RECOVERY.perWeek && !days.includes(today); };
// O que fazer num dia livre, para as frases do Hoje
const restIdeas = (today) => (recoveredEnough(today) ? 'descansa ou corre' : 'descansa, corre ou faz a recuperação ativa');

// Num dia livre, em cima: é o que há para fazer hoje. Com as da semana já feitas, manda descansar
function recoveryPanel(today) {
  const days = E.recoveryDays(today);
  const enough = recoveredEnough(today);
  return `<section class="panel recovery" data-log-date="${today}">
    <div class="meals-head"><h2 class="panel-title">Recuperação ativa</h2><span class="muted small">Esta semana: <strong class="num">${days.length} de ${RECOVERY.perWeek}</strong></span></div>
    ${enough ? `<p>Já fizeste ${days.length} esta semana: hoje descansa mesmo.</p><details data-keep="recovery"><summary>Marcar na mesma</summary>${recoveryOptions(today)}</details>`
    : `<p class="muted small">${esc(RECOVERY.rule)}</p>${recoveryOptions(today)}`}
  </section>`;
}

function habitsCard(realToday, trainingDayToday, recoveryToday) {
  // Dia dos registos: hoje, ou ontem / outro dia passado escolhido nos botões
  const today = logDay();
  const isToday = today === realToday;
  const trainingDay = isToday && trainingDayToday;
  const h = E.habitsFor(today);
  // Nos dias livres de hoje, a recuperação ativa está num painel em cima; aqui só para hoje "não dá" e para dias passados sem treino
  const recovery = isToday ? recoveryToday : !E.sessions().some((s) => s.date === today);
  const target = E.proteinTarget();
  const bwToday = E.bodyweightEntries().find((b) => b.date === today);
  return `
  <section class="panel ${isToday ? '' : 'log-past'}" data-log-date="${today}">
    <div class="meals-head">
      <h2 class="panel-title">${isToday ? 'O teu dia' : esc(dayWord(today, true))}</h2>
      ${daySwitch()}
    </div>
    ${isToday ? '' : `<p class="muted small log-past-note">Estás a registar ${esc(dayWord(today))}. Volta a "Hoje" quando acabares.</p>`}
    <div class="daily">
      ${trainingDay ? `<div class="daily-row"><div class="daily-label">Antes do treino</div><div class="daily-value"><span>Lanche por volta das 17h, antes de saíres do trabalho: sandes e iogurte, ou banana e skyr.</span></div></div>` : ''}
      ${(() => {
        const ws = E.waistStats();
        const ss = E.shoulderStats();
        const bits = [];
        if (ws && ws.daysSince >= 7) bits.push(`cintura há ${ws.daysSince} dias`);
        if (ws && (!ss || ss.daysSince >= 28)) bits.push(ss ? `ombros há ${ss.daysSince} dias` : 'ombros ainda por medir');
        return bits.length && isToday ? `<div class="daily-row"><div class="daily-label">Medidas</div><div class="daily-value"><span>Última medição: ${bits.join(', ')}.</span> <a class="link" href="#/corpo">Medir</a></div></div>` : '';
      })()}
      ${isToday ? (() => {
        const c = cavalaWeek(today);
        const done = c.eaten >= c.target;
        const home = c.home === null || c.home === undefined ? '' : c.home > 0 ? ` Em casa: ${fmtNum(c.home)} ${c.home === 1 ? 'lata' : 'latas'}.` : ' Não tens latas em casa: compra mais.';
        return `<div class="daily-row"><div class="daily-label">Cavala</div><div class="daily-value"><span><strong class="num">${fmtNum(c.eaten)} de ${c.target}</strong> latas esta semana.</span> <span class="muted small">${done ? 'Ómega-3 da semana feito.' : `Come cavala, pelo ómega-3.${home}`}</span></div></div>`;
      })() : ''}
      <div class="daily-row">
        <div class="daily-label">Peso ${isToday ? 'de hoje' : `de ${esc(dayWord(today))}`}</div>
        ${bwToday && editBw !== today
          ? `<div class="daily-value"><span class="num big2">${fmt1(bwToday.kg)} kg</span> <button class="link" data-act="bw-edit">Alterar</button></div>`
          : `<form class="inline-form" data-form="bw"><input name="kg" inputmode="decimal" ${bwToday ? `value="${fmtNum(bwToday.kg)}"` : `placeholder="${fmt1(E.latestBodyweight())}"`} aria-label="Peso em kg" class="input num"><span class="unit">kg</span><button class="btn secondary small">Guardar</button>${bwToday ? '<button type="button" class="btn ghost small" data-act="bw-cancel">Cancelar</button>' : ''}</form>`}
      </div>
      <div class="daily-row">
        <div class="daily-label">Proteína <span class="muted">aprox.</span></div>
        <div class="daily-value">${proteinBlock(h, target, { compact: true })}</div>
      </div>
      <div class="daily-row">
        <div class="daily-label">Creatina</div>
        <div class="daily-value">
          <button class="toggle ${h.creatine ? 'on' : ''}" data-act="creatine" aria-pressed="${h.creatine}">${h.creatine ? icons.check + ' Tomada' : 'Marcar como tomada'}</button>
          <span class="muted small">${esc(E.S().creatineNote || '1 medida por dia')}${E.creatineStreak() > 1 ? `, ${E.creatineStreak()} dias seguidos` : ''}</span>
        </div>
      </div>
      <div class="daily-row">
        <div class="daily-label">Pulsos <span class="muted">em casa</span></div>
        <div class="daily-value">
          <button class="toggle ${h.wristMob ? 'on' : ''}" data-act="wrist-mob" aria-pressed="${!!h.wristMob}">${h.wristMob ? icons.check + ' Feito' : 'Marcar como feito'}</button>
          <span class="muted small">Mobilidade para o false grip, 2 min${E.habitStreak('wristMob') > 1 ? `, ${E.habitStreak('wristMob')} dias seguidos` : ''}</span>
          <details class="wrist-how" data-keep="wrist-how"><summary>Como fazer</summary><ol class="small">
            <li>De joelhos, costas das mãos no chão e dedos virados para os joelhos. Estica os cotovelos o mais que puderes, sem as mãos levantarem: 15 s.</li>
            <li>Na mesma posição, com os cotovelos esticados, tenta juntar as mãos uma à outra sem as mexer: 10 s.</li>
            <li>Mãos fechadas, com os nós dos dedos no chão: estica os cotovelos e volta, 10 vezes.</li>
          </ol><p class="muted small">Desconforto no pulso é normal; dor aguda não. Se for o cotovelo a doer, não estiques tanto.</p></details>
        </div>
      </div>
      ${recovery ? `<div class="daily-row">
        <div class="daily-label">Recuperação ativa</div>
        <div class="daily-value">
          ${RECOVERY.options.map((o) => `<button class="toggle ${h.recovery === o.id ? 'on' : ''}" data-act="recovery" data-v="${o.id}" aria-pressed="${h.recovery === o.id}">${h.recovery === o.id ? icons.check : ''} ${o.label}</button>`).join('')}
          <span class="muted small">Só se fizeste. Caminhada, floor press com 4 kg ou bicicleta, sempre leve.</span>
        </div>
      </div>` : ''}
      ${(() => {
        const band = E.sleepBand(h);
        return `<div class="daily-row">
        <div class="daily-label">Sono <span class="muted">${isToday ? 'esta noite' : 'na noite antes'}</span></div>
        <div class="daily-value sleep-pick">
          ${E.SLEEP_BANDS.map((x) => `<button class="toggle sleep-${x.value} ${band === x.value ? 'on' : ''}" data-act="sleep-band" data-v="${x.value}" aria-pressed="${band === x.value}">${x.label}</button>`).join('')}
          ${h.sleep ? `<span class="muted small">${fmtNum(h.sleep)} h registadas em Corpo</span>` : ''}
        </div>
      </div>`;
      })()}
    </div>
    <div class="day-image">
      <button class="btn secondary" data-act="day-image">${icons.image} Imagem ${isToday ? 'do dia' : `de ${esc(dayWord(today))}`} para a história</button>
    </div>
  </section>`;
}

// Os 7 dias da semana: feito, por repor, reposto, por fazer, descanso
function weekDots(st, today) {
  const { places } = E.weekAhead(st.week, E.superaShut());
  const lbl = { feito: 'feito', extra: 'treino extra', falhado: 'por repor', reposto: 'reposto noutro dia', 'por-fazer': 'por fazer', livre: 'sem treino', antes: 'antes de começares' };
  return `<div class="week-dots" aria-label="Dias desta semana">${st.days.map((d) => {
    const t = d.plan === 'supera' || d.plan === 'estadio';
    const kind = d.status === 'feito' || d.status === 'extra' ? 'done' : d.status === 'falhado' ? 'miss' : d.status === 'reposto' ? 'rest' : t || E.isFlex(d.plan) ? 'todo' : 'rest';
    const letter = WEEKDAYS[weekday(d.date)].slice(0, 3);
    const makeup = E.isFlex(d.plan) && places[d.date];
    const what = makeup ? `repor no ${PLACE_NAME[makeup]}` : d.plan === 'livre-supera' ? 'reposição no Supera' : E.isFlex(d.plan) ? 'reposição' : PLACE_NAME[d.plan] || d.plan;
    return `<span class="wd ${kind} ${d.date === today ? 'today' : ''} ${E.isFlex(d.plan) && !makeup ? 'flex' : ''}" title="${esc(`${fmtDate(d.date)}: ${what}, ${lbl[d.status] || ''}`)}"><i>${letter}</i></span>`;
  }).join('')}</div>`;
}

function clock(ms) {
  const d = new Date(ms);
  return ms ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : '';
}

function dayLabel(iso, today) {
  return iso === addDays(today, 1) ? 'Amanhã' : capital(weekdayName(iso));
}

// Resumo do treino feito hoje, no lugar do próximo treino
function doneCard(s) {
  const work = s.exercises.map((e) => ({ e, sets: e.sets.filter((x) => x.kind !== 'warm') })).filter((x) => x.sets.length);
  const nSets = work.reduce((a, x) => a + x.sets.length, 0);
  const bench = E.exerciseHistory('bench').find((h) => h.sessionId === s.id);
  const prs = E.sessionPRs(s);
  const dur = s.duration || (s.finishedAt - s.startedAt);
  return `<section class="done-card">
    <div class="done-head">
      <span class="done-badge">${icons.check} Treino terminado</span>
      <h2>${esc(E.dayTitle(s.day))}</h2>
      ${s.startedAt && s.finishedAt ? `<p class="muted">Das ${clock(s.startedAt)} às ${clock(s.finishedAt)}</p>` : ''}
    </div>
    <div class="summary done-stats">
      <div class="stat"><span class="num big2">${fmtDuration(dur)}</span><span class="muted">duração</span></div>
      <div class="stat"><span class="num big2">${nSets}</span><span class="muted">séries</span></div>
      ${bench && bench.e1rm ? `<div class="stat"><span class="num big2">${fmt1(bench.e1rm)} kg</span><span class="muted">1RM estimado no bench press</span></div>` : ''}
    </div>
    ${prs.length ? `<div class="done-prs"><strong>Recordes</strong><ul>${prs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
    ${sessionMeta(s)}
    <div class="done-ex">${work.map(({ e, sets }) => `
      <div class="sess-ex">
        <h3>${esc(E.exInfo(e.ex, e).name)}</h3>
        <p class="sess-sets num">${sets.map((x) => `<span class="${x.kind === 'top' ? 'top' : ''}">${esc(setLine(e.ex, x, e))}</span>`).join('')}</p>
        ${attemptNote(e)}
      </div>`).join('')}</div>
    ${s.notes ? `<p class="sess-notes">${esc(s.notes)}</p>` : ''}
    <a class="btn secondary" href="#/sessao/${esc(s.id)}">Ver ou editar</a>
  </section>`;
}

// Treino que a app vai pedir num dia, só para mostrar. Montá-lo dá trabalho e o Hoje mostra vários: fica guardado
// até algum treino, peso ou definição mudar. O treino a sério monta-se de novo em "Começar treino".
const preview = (day, iso) => E.cached(`preview ${day} ${iso}`, () => E.buildSession(day, { iso }));

// Próximos dias com treino; tocar num mostra o plano dele mais abaixo
// Série principal do supino num treino futuro, para se ver logo na lista (ex.: "Bench press 90 kg × 1")
function mainLift(u) {
  const e = preview(u.day, u.date).exercises.find((x) => BENCH_FAMILY.includes(x.ex));
  const s = e && e.sets.find((x) => x.kind !== 'warm');
  const reps = s && (s.reps || s.tReps);
  return s && s.w ? `${E.exInfo(e.ex).name} ${fmtNum(s.w)} kg${reps ? ` × ${typeof reps === 'number' ? fmtNum(reps) : reps}` : ''}` : '';
}

function upcomingList(up, today, shown, fixed = false) {
  if (!up.length) return '<p class="muted">Sem treinos no plano para os próximos dias.</p>';
  const seen = new Set();
  const { options } = E.weekAhead(weekStart(today), E.superaShut());
  const makeup = options.includes(today) ? { date: today } : up.find((u) => u.makeup && options.includes(u.date));
  return `<ul class="up-list">${up.map((u) => {
    // Só na primeira vez de cada treino: os pesos da vez seguinte dependem do que fizeres nesta
    const lift = u.place && !seen.has(u.day) ? mainLift(u) : '';
    if (u.place) seen.add(u.day);
    const what = u.place
      ? `<span class="up-what">${esc(E.dayTitle(u.day))}${u.makeup ? ' <span class="tag">repor</span>' : u.swapped ? ' <span class="tag">trocado</span>' : ''}${u.rain && u.rain.p >= 40 ? ` <span class="muted small">chuva ${u.rain.p}%</span>` : ''}${lift ? `<br><span class="muted small">${esc(lift)}</span>` : ''}</span>`
      : `<span class="up-what muted">Livre${makeup && options.includes(u.date) ? `, se treinares ${when(makeup.date)}` : weekStart(u.date) > today ? ', se não faltares a nenhum treino' : ''}</span>`;
    const inner = `<span class="up-day">${esc(dayLabel(u.date, today))} <span class="muted">${esc(fmtDate(u.date))}</span></span>${what}`;
    return `<li>${u.place && !fixed
      ? `<button class="up-row ${shown && shown.date === u.date ? 'on' : ''}" data-preview="${u.place}:${u.day}:${u.date}">${inner}</button>`
      : `<div class="up-row static">${inner}</div>`}</li>`;
  }).join('')}</ul>`;
}

// Porque é que um treino não fica num dia (ver whyNot no motor), numa frase
function whyText(place, iso, day = when(iso)) {
  const w = E.whyNot(place, iso);
  if (!w) return '';
  if (w.kind === 'sexta') return 'à sexta só dá no Supera, à hora de almoço';
  if (w.kind === 'chuva') return `${day} ${E.rainLikely(iso) ? 'há previsão de chuva' : 'pode chover'} no Estádio (${w.p}% entre as 17h e as 21h)`;
  if (w.kind === 'fechado') return `${day} o Supera está fechado`;
  if (w.kind === 'tarde') return `hoje já é tarde para o Supera (fecha às ${w.to})`;
  if (w.kind === 'almoco') return 'à sexta só dá à hora de almoço, que já passou';
  return `ontem já treinaste no ${PLACE_NAME[place]}`;
}

// O que conta nos dias em causa: horas do Supera (ao fim de semana e nos feriados fecha mais cedo) e chuva no Estádio
function conditions(items) {
  const hours = items.filter((x) => x.place === 'supera').map((x) => ({ x, h: E.placeHours('supera', x.date) })).filter(({ x, h }) => h.open && (h.holiday || [0, 6].includes(weekday(x.date))));
  const rain = items.filter((x) => x.place === 'estadio').map((x) => ({ x, r: E.rainOn(x.date) })).filter(({ r }) => r);
  return (hours.length ? ` O Supera abre ${listOf(hours.map(({ x, h }) => `${when(x.date)} das ${h.from} às ${h.to}`), 'e')}.` : '')
    + (rain.some(({ r }) => r.p >= 40) ? ` Chuva no Estádio entre as 17h e as 21h: ${rain.map(({ x, r }) => `${when(x.date)} ${r.p}%`).join(', ')}.` : '');
}

// Dia de reposição com treinos por fazer: o que falta, quando se faz e, se não é hoje, porquê
function makeupBanner(today, rec, up, isDone) {
  const st = E.weekStatus(today);
  const wk = E.weekAhead(st.week, E.superaShut());
  const owed = [...(rec.kind === 'repor' ? [rec] : []), ...up.filter((u) => u.makeup && u.date <= addDays(st.week, 6))];
  const n = owed.length + wk.left.length;
  if (!n) {
    const all = wk.missing ? '' : `Já fizeste os ${st.target} treinos desta semana${st.extra ? ` e mais ${st.extra}` : ''}: ${restIdeas(today)}. `;
    return `<section class="banner"><div><strong>Hoje é livre</strong><p>${all}O próximo treino é o <strong>${esc(dayName(rec.day))}</strong>, ${when(rec.date)}.</p></div></section>`;
  }
  const count = `Esta semana fizeste ${st.done} de ${st.target} treinos`;
  const name = (u) => `<strong>${esc(dayName(u.day))}</strong>`;
  const at = (u) => `${when(u.date)}${E.basePlanFor(u.date) === 'livre-supera' ? ' (à hora de almoço)' : ''}`;
  const later = st.days.filter((d) => E.isFlex(d.plan) && d.date > today).map((d) => d.date);
  const next = `O próximo treino é o ${esc(dayName(rec.day))}`;
  const [first] = owed;
  let title;
  let text;
  if (!first) {
    // Nenhum cabe no que resta da semana
    title = next;
    const why = isDone ? 'hoje já treinaste' : whyText(wk.left[0], today);
    text = `${count}. O que falta já não cabe nesta semana${why ? `: ${why}` : ''}. Fica para ${forDay(rec.date)}.`;
  } else if (n === 1) {
    const others = wk.options.filter((d) => d !== first.date && d > today);
    const days = [first.date, ...others].map((date) => ({ place: first.place, date }));
    const wet = first.place === 'estadio' && E.rainLikely(first.date); // só fica num dia de chuva se não houver nenhum seco
    const last = 'a próxima semana começa por ele.';
    if (first.date === today) {
      title = later.length ? 'Hoje dá para repor' : 'Hoje é o último dia para repor';
      text = `${count}: falta o ${name(first)}. ${others.length ? `Faz ${listOf([at(first), ...others.map(when)], 'ou')}, como der mais jeito.`
        : later.length ? `Faz hoje: ${listOf(later.map((d) => whyText(first.place, d)).filter(Boolean), 'e')}.` : `Se hoje não der, ${last}`}${conditions(days)}${wet && others.length ? ` Se não der em nenhum, ${last}` : ''}`;
    } else {
      const why = isDone ? 'hoje já treinaste' : whyText(first.place, today);
      const could = !isDone && !['tarde', 'almoco', 'fechado'].includes((E.whyNot(first.place, today) || {}).kind) && new Date().getHours() < 21;
      title = next;
      text = `É o que te falta esta semana (fizeste ${st.done} de ${st.target}). Faz ${listOf([first.date, ...others].map(when), 'ou')}${why ? `: ${why}` : ''}.${could ? ' Se hoje te der jeito, também conta.' : ''}${conditions(days)}${wet ? ` Se não der, ${last}` : ''}`;
    }
  } else {
    const more = wk.left.length;
    // Se o Estádio vem primeiro para fugir à chuva dos dias seguintes, diz
    const rain = owed.some((u) => u.place === 'estadio' && !E.rainLikely(u.date)) ? later.filter((d) => E.rainLikely(d)) : [];
    title = first.date > today ? next : n > later.length ? 'Hoje é obrigatório' : 'Hoje dá para repor';
    text = `${count}. Faltam ${n}: ${listOf(owed.map((u) => `${name(u)} ${at(u)}`), 'e')}.${more ? ` ${more === 1 ? 'O outro já não cabe' : `Os outros ${more} já não cabem`} nesta semana: a próxima começa por aí.` : ''}${rain.length ? ` ${capital(whyText('estadio', rain[0]))}.` : ''}${conditions(owed)} Um treino por dia: não faças dois no mesmo dia para compensar.`;
  }
  return `<section class="banner must-banner"><div><strong>${title}</strong><p>${text}</p></div></section>`;
}

export function renderToday(root) {
  const S = E.S();
  if (!S.onboarded) return navigate('#/inicio');
  const today = todayISO();
  const plan = E.planFor(today);
  const trainingDay = plan === 'supera' || plan === 'estadio';
  // Treino aberto neste dispositivo que ficou esquecido: de outro dia, com mais de 4 horas,
  // ou começado antes de um treino que já guardaste hoje (por exemplo, noutro dispositivo)
  const openActive = local.active;
  const savedAfter = openActive ? E.sessions().filter((x) => x.date === today && (x.finishedAt || 0) > (openActive.startedAt || 0)) : [];
  const staleActive = !!openActive && (openActive.date !== today || Date.now() - (openActive.startedAt || 0) > 4 * 3600e3 || savedAfter.length > 0);
  const active = staleActive ? null : openActive;
  // Já treinaste hoje: mostra o resumo e, abaixo, os próximos treinos
  const doneToday = active ? [] : E.sessions().filter((x) => x.date === today).reverse();
  const isDone = doneToday.length > 0;
  const noteToday = E.dayNote(today);
  const skippedToday = trainingDay && !isDone && !!noteToday && !!noteToday.skip;
  // O treino que a app recomenda. Se é noutro dia (já treinaste, hoje não dá, o que falta só pode ser depois), later diz qual
  const rec = E.nextWorkout();
  const later = !active && rec && rec.kind === 'depois' ? rec : null;
  // Próximos treinos: depois de treinares, e também nos dias sem treino marcado (reposição, descanso, corrida, "hoje não dá")
  const showUp = !active && (isDone || skippedToday || !trainingDay);
  const up = showUp ? E.upcomingPlan(today) : [];
  const nextUp = up.find((u) => u.place);
  const autoPlace = rec ? rec.place : trainingDay ? plan : 'supera';
  const place = chosenPlace || autoPlace;
  const order = E.dayOrder(place);
  // Depois de treinares, "a seguir" é o próximo treino marcado nesse sítio, não um extra desta semana
  const upHere = isDone ? up.find((u) => u.place === place) : later && later.place === place ? later : null;
  const next = upHere ? upHere.day : E.nextDay(place);
  const day = chosenDay && order.includes(chosenDay) ? chosenDay : next;
  const shown = isDone ? (up.find((u) => u.place === place && u.day === day) || up.find((u) => u.place === place) || null)
    : upHere && upHere.day === day ? upHere : null;
  const hoursIso = shown ? shown.date : today;
  const deloadOn = E.isDeloadWeek();
  // Monta o treino com as regras do dia em que vai ser feito (a próxima semana já não é de deload, por exemplo)
  const session = preview(day, hoursIso);
  const tpl = DAYS[day];
  const hours = E.placeHours(place, hoursIso);
  const hoursWhen = hoursIso === today ? 'hoje' : hoursIso === addDays(today, 1) ? 'amanhã' : weekdayName(hoursIso);
  const closedNow = hoursIso === today && !!hours && hours.open && !hours.always && clock(Date.now()).padStart(5, '0') >= hours.to.padStart(5, '0');
  const main = session.exercises.find((e) => BENCH_FAMILY.includes(e.ex));
  const mainSets = main ? main.sets.filter((s) => s.kind !== 'warm') : [];
  const W = mainSets.length ? mainSets[0].w : null;
  const plates = W ? platesFor(W, S.bar, S.plates) : null;
  const stage = MU_STAGES[E.muStage() - 1];
  const sugg = E.deloadSuggestion();
  const showSugg = sugg && local.dismissDeload !== weekStart(today);
  const week = E.weekSummary();
  const mins = E.estimateMinutes(session);
  const firstEver = E.sessions().length === 0;

  let html = header('Hoje', { sub: fmtDateLong(today) });
  // Sincronização com erro: no telemóvel o indicador da barra lateral não aparece, por isso avisa aqui
  if (local.sync.token && local.sync.status === 'error') {
    const last = local.sync.lastSync ? new Date(local.sync.lastSync) : null;
    const when = last ? ` desde ${fmtDate(todayISO(last))} às ${String(last.getHours()).padStart(2, '0')}:${String(last.getMinutes()).padStart(2, '0')}` : '';
    html += `<section class="banner warn sync-banner"><p><strong>Os dados deste dispositivo não estão a ser guardados no GitHub${when}.</strong> ${esc(local.sync.lastError || '')}</p><div class="row-actions"><button class="btn small primary" data-act="sync-retry">Tentar outra vez</button><a class="btn small ghost" href="#/mais/sync">Ver sincronização</a></div></section>`;
  }
  html += E.generalReminders(today).map((r) => `<section class="daily-reminder"><p><strong>${esc(r.title || 'Lembrete')}:</strong> ${esc(r.short || '')}${(r.items || []).map((i) => ` <span class="muted">${esc(i)}</span>`).join('')}</p><button class="btn ghost small" data-act="general-reminder-done" data-id="${esc(r.id)}">Já não preciso</button></section>`).join('');

  if (staleActive) {
    const nDone = openActive.exercises.reduce((a, e) => a + e.sets.filter((x) => x.done && x.kind !== 'warm').length, 0);
    html += `<section class="banner stale-banner"><div><strong>Ficou um treino aberto neste dispositivo</strong>
      <p>${esc(E.dayTitle(openActive.day))}, começado há ${fmtDuration(Date.now() - openActive.startedAt)}${openActive.date !== today ? ` (${esc(fmtDate(openActive.date))})` : ''} e nunca terminado.${savedAfter.length ? ` Hoje já guardaste o ${esc(E.dayTitle(savedAfter[0].day))}, por isso este pode ser descartado.` : ''} ${nDone ? `Tem ${nDone} ${nDone === 1 ? 'série feita' : 'séries feitas'}: abre-o para terminar e guardar, se for para manter.` : 'Não tem nenhuma série feita.'}</p></div>
      <div class="banner-actions"><button class="btn secondary small" data-act="stale-discard">Descartar</button><a class="btn ghost small" href="#/treino">Abrir</a></div></section>`;
  }

  if (active) {
    const elapsed = Date.now() - active.startedAt;
    html += `<section class="banner active-banner">
      <div><strong>Treino em curso: ${esc(E.dayTitle(active.day))}</strong><p>Começou há ${fmtDuration(elapsed)}.</p></div>
      <a class="btn primary" href="#/treino">Continuar treino</a>
    </section>`;
  }

  const missed = E.missedDays(today);

  if (!active && missed.length) {
    const m = missed[0];
    html += `<section class="banner miss-banner"><div><strong>${esc(capital(weekdayName(m.date)))}, ${esc(fmtDate(m.date))}: treino do ${PLACE_NAME[m.plan]} sem registo</strong>
      <p>Faltar acontece${rec && rec.place === m.plan && !isDone ? ': o próximo treino é esse mesmo' : '; a app retoma onde ficaste'}. Diz o que aconteceu, para ficar no histórico.</p></div>
      <div class="banner-actions"><button class="btn secondary small" data-act="miss-reason" data-date="${m.date}">Registar motivo</button><button class="btn ghost small" data-act="miss-none" data-date="${m.date}">Sem motivo</button></div></section>`;
  }

  if (!active && skippedToday) {
    // O treino falhado é o próximo; se nesse dia não puder ser, diz porquê e quando fica
    const same = later && later.place === noteToday.plan;
    const moved = !same && up.find((u) => u.place === noteToday.plan);
    const after = !later ? '' : same ? ` O próximo treino continua a ser este: <strong>${esc(dayName(later.day))}</strong>, ${when(later.date)}.`
      : ` O próximo treino é o <strong>${esc(dayName(later.day))}</strong>, ${when(later.date)}${whyText(noteToday.plan, later.date) ? `: ${whyText(noteToday.plan, later.date, 'nesse dia')}` : ''}.${moved ? ` O de hoje fica para ${forDay(moved.date)}.` : ''}`;
    html += `<section class="banner"><div><strong>Hoje fica sem treino</strong><p>Motivo: ${esc(E.reasonLabel(noteToday.reason))}${noteToday.note ? ` (${esc(noteToday.note)})` : ''}.${after}</p></div><button class="btn secondary small" data-act="unskip">Afinal vou treinar</button></section>`;
  } else if (!active && plan === 'corrida') {
    html += `<section class="banner"><div><strong>Dia de corrida</strong><p>No teu plano, hoje é para correr. Regista a corrida em Corpo.${later ? ` O próximo treino é o <strong>${esc(dayName(later.day))}</strong>, ${when(later.date)}.` : ''} Se quiseres treinar na mesma, escolhe abaixo.</p></div><a class="btn secondary small" href="#/corpo">Registar corrida</a></section>`;
  } else if (!active && E.isFlex(plan) && rec) {
    if (rec.kind === 'opcional') {
      const w = E.weekStatus(today);
      html += `<section class="banner"><div><strong>Hoje é opcional</strong><p>Já fizeste os ${w.target} treinos desta semana${w.extra ? ` e mais ${w.extra}` : ''}. Se te apetecer, Supera (o C, treino extra); se não, ${restIdeas(today)}. Qualquer opção está certa.</p></div><a class="btn secondary small" href="#/corpo">Registar corrida</a></section>`;
    } else if (!isDone || E.weekAhead(weekStart(today)).missing) html += makeupBanner(today, rec, up, isDone);
  } else if (!active && plan === 'descanso') {
    html += `<section class="banner"><div><strong>Dia de descanso</strong><p>Recuperar também faz parte do plano.${later ? ` O próximo treino é o <strong>${esc(dayName(later.day))}</strong>, ${when(later.date)}.` : ''} Se quiseres treinar na mesma, escolhe abaixo.</p></div></section>`;
  }

  // Dia trocado (Supera ↔ Estádio) e chuva no Estádio
  const todo = !active && !isDone && !skippedToday && trainingDay;
  const change = todo ? E.planChange(today) : null;
  const { first } = E.weekAhead(weekStart(today));
  if (change) {
    const why = change.reasons.map((r) => (r.kind === 'falta' ? `o treino do ${PLACE_NAME[r.place]}${!r.old ? ` de ${weekdayName(r.missed)}` : r.old === addDays(weekStart(today), -7) ? ' da semana passada' : ''} ficou por fazer, e o que falta vem sempre primeiro`
      : r.kind === 'seguido' ? `ontem treinaste no ${PLACE_NAME[r.place]}`
        : r.kind === 'chuva' ? `${r.date ? `${when(r.date)} ` : ''}há ${r.p}% de probabilidade de chuva no Estádio entre as 17h e as 21h`
          : `o ${PLACE_NAME[r.place]} está fechado`));
    const moved = change.movedTo ? ` O ${PLACE_NAME[change.base]} passa para ${forDay(change.movedTo)}.` : '';
    const r = E.rainOn(today);
    const maybe = change.plan === 'estadio' && r && r.p >= 40 && !E.rainLikely(today) ? ` Pode chover (${r.p}% entre as 17h e as 21h): se chover, faz hoje o Supera.` : '';
    html += `<section class="banner swap-banner"><div><strong>Hoje é dia de ${PLACE_NAME[change.plan]}, não de ${PLACE_NAME[change.base]}</strong>
      <p>A app trocou os dias${why.length ? ` porque ${why.join(' e ')}` : ' para não treinares no mesmo sítio dois dias seguidos'}.${moved}${maybe} Se preferires o plano normal, escolhe o sítio abaixo.</p></div></section>`;
  } else if (todo && first && first.place !== plan && (first.missed || first.old) && whyText(first.place, today)) {
    // O que falta não pode ser hoje: diz porquê e quando fica
    html += `<section class="banner swap-banner"><div><strong>O treino do ${PLACE_NAME[first.place]} que falta fica para ${first.on ? forDay(first.on) : 'depois'}</strong>
      <p>${capital(whyText(first.place, today))}, por isso hoje é dia de ${PLACE_NAME[plan]}.</p></div></section>`;
  }
  if (todo && plan === 'estadio' && E.rainLikely(today)) {
    const r = E.rainOn(today);
    html += `<section class="banner warn"><p><strong>Previsão de chuva no Estádio entre as 17h e as 21h</strong> (${r.p}%${r.mm ? `, ${fmt1(r.mm)} mm` : ''}). Se chover, treina hoje no Supera: escolhe abaixo.</p></section>`;
  }

  const stockSug = E.stockSuggestions(today).filter((s) => s.level !== 'info' || s.purchase).slice(0, 2);
  if (stockSug.length) {
    html += `<section class="banner stock-banner"><div><strong>Compras e stock</strong>${stockSug.map((s) => `<p>${esc(s.text)}</p>`).join('')}</div><a class="btn secondary small" href="#/mais/stock">Ver</a></section>`;
  }

  if (firstEver && place === 'supera') {
    html += `<section class="banner"><div><strong>Primeiro treino no Supera</strong><p>Vê se há discos de 1,25 kg (se não houver, tira-os em Mais → Definições), e cinto de lastro.</p></div></section>`;
  }

  if (deloadOn) {
    html += `<section class="banner"><div><strong>Semana de deload</strong><p>Menos séries e cerca de 10% menos peso em todos os exercícios.</p></div><button class="btn secondary small" data-act="deload-off">Desativar</button></section>`;
  } else if (showSugg) {
    html += `<section class="banner"><div><strong>Altura de um deload?</strong><p>${esc(sugg.reason)}</p></div>
      <div class="banner-actions"><button class="btn secondary small" data-act="deload-on">Fazer esta semana</button><button class="btn ghost small" data-act="deload-dismiss">Agora não</button></div></section>`;
  }

  // Dia livre: nada para treinar hoje, ou só o treino extra
  const freeDay = !active && !isDone && !skippedToday && plan !== 'corrida' && !!rec && ['opcional', 'depois'].includes(rec.kind);
  if (freeDay) html += recoveryPanel(today);

  if (isDone) {
    html += doneToday.map(doneCard).join('');
    html += `<section class="panel next-panel">
      <h2 class="panel-title">Próximos treinos</h2>
      ${upcomingList(up, today, chosenDay || chosenPlace ? shown : null)}
    </section>`;
  }

  html += `${isDone ? `<details class="next-details" data-keep="next-details" ${chosenDay || chosenPlace ? 'open' : ''}><summary>${shown ? `Ver o treino de ${esc(dayLabel(shown.date, today).toLowerCase())} em detalhe` : 'Ver os treinos em detalhe'}</summary>` : ''}<section class="today-hero">
    <div class="place-row">
      <div class="seg place-pick" role="group" aria-label="Onde treinas">
        ${['supera', 'estadio'].map((pl) => `<button class="seg-btn ${pl === place ? 'on' : ''}" data-place="${pl}" aria-pressed="${pl === place}">${esc(PLACES[pl].short)}${rec && rec.place === pl ? ` <small>(${rec.kind === 'depois' ? 'a seguir' : rec.makeup ? 'em falta' : rec.kind === 'plano' ? 'plano' : 'sugerido'})</small>` : ''}</button>`).join('')}
      </div>
      <p class="place-hours ${hours && (!hours.open || closedNow) ? 'closed' : ''}">${hours && hours.always ? 'Parque de calistenia com acesso livre' : hours && hours.open ? `${closedNow ? `Já fechou: hoje abriu das ${hours.from} às ${hours.to}` : `Aberto ${hoursWhen} das ${hours.from} às ${hours.to}`} <span class="muted">(${hours.holiday ? `${esc(hours.holiday)}: horário de feriado` : 'horário do Supera'})</span>` : `Fechado ${hoursWhen} <span class="muted">(horário do Supera)</span>`}</p>
    </div>
    <div class="day-pick" role="group" aria-label="Escolher o treino">
      ${order.map((d) => `<button class="day-chip ${d === day ? 'on' : ''}" data-day="${d}" aria-pressed="${d === day}">
        <span class="day-letter">${d}</span><span class="day-name">${esc(DAYS[d].title)}</span>${E.isExtraDay(d) ? '<span class="day-next extra">extra</span>' : d === next ? '<span class="day-next">a seguir</span>' : ''}</button>`).join('')}
    </div>
    <div class="hero-main">
      <div class="hero-head">
        <h2>${esc(E.dayTitle(day))}</h2>
        <p class="muted">${esc(tpl.blurb)} Cerca de ${mins} min.</p>
      </div>
      ${main && W ? `
      <div class="hero-lift">
        <div class="hero-lift-text">
          <span class="hero-ex">${esc(E.exInfo(main.ex).name)}</span>
          <span class="hero-weight num">${fmtNum(W)}<small> kg</small></span>
          <span class="hero-target">${esc(main.target)}</span>
        </div>
        <div class="hero-bar">${barbellSVG(plates)}<p class="plate-text">${esc(plateText(plates))}</p></div>
        ${E.remindersFor(main.ex, hoursIso).map((r) => `<p class="hero-reminder"><strong>Lembrete:</strong> ${esc(r.short || r.title || '')} <span class="muted">Tens as dicas todas no treino.</span></p>`).join('')}
      </div>` : place === 'estadio' ? `
      <div class="hero-lift">
        <div class="hero-lift-text">
          <span class="hero-ex">Muscle-up</span>
          <span class="hero-weight num">Fase ${stage.n}<small> de 4</small></span>
          <span class="hero-target">${esc(stage.name)}</span>
        </div>
        <div class="hero-mu"><p><strong>Para passar de fase:</strong> ${esc(stage.goal)}</p><p class="muted small">Faz o muscle-up primeiro, ainda fresco. Se correres hoje, corre depois.</p></div>
      </div>` : ''}
      <ol class="plan-list">
        ${session.exercises.map((e) => `
          <li class="${BENCH_FAMILY.includes(e.ex) || e.mode === 'skill' ? 'is-main' : ''}">
            <span class="plan-name">${esc(E.exInfo(e.ex, e).name)}</span>
            <span class="plan-target num">${esc(e.target)}</span>
            <span class="plan-weight">${esc(weightSummary(e))}</span>
          </li>`).join('')}
      </ol>
      ${active ? '' : `<button class="btn ${isDone || shown ? 'secondary' : 'primary'} block big" data-act="start">${isDone ? 'Começar outro treino hoje' : shown ? 'Começar já hoje' : 'Começar treino'}</button>${shown && deloadOn && !session.deload ? '<p class="muted small">Se o começares hoje, sai em versão de deload, porque esta semana ainda é leve.</p>' : ''}`}
      ${!active && trainingDay && !skippedToday && !isDone ? `<button class="btn ghost block small skip-btn" data-act="skip-today">Hoje não dá para treinar</button>` : ''}
    </div>
  </section>${isDone ? '</details>' : ''}`;
  if (showUp && !isDone && nextUp) {
    html += `<section class="panel next-panel">
      <h2 class="panel-title">Próximos treinos</h2>
      ${upcomingList(up, today, null, true)}
    </section>`;
  }

  html += `<div class="two-col">`;
  html += habitsCard(today, trainingDay && !isDone && !skippedToday, !active && !isDone && (skippedToday || plan === 'corrida'));
  html += `<section class="panel">
    <h2 class="panel-title">Esta semana</h2>
    <p class="week-line"><span class="num big2">${week.sessions}</span> de ${week.target} treinos${week.status.extra ? ` <span class="tag">+${week.status.extra} extra</span>` : ''}${week.km ? `, <span class="num big2">${fmt1(week.km)}</span> km de corrida` : ''}</p>
    ${weekDots(week.status, today)}
    ${(() => {
      const wk = E.weekAhead(week.status.week, E.superaShut());
      const owed = [...(rec && rec.kind === 'repor' ? [rec] : []), ...E.upcomingPlan(today).filter((u) => u.makeup && u.date <= addDays(week.status.week, 6))];
      const others = owed.length === 1 ? wk.options.filter((d) => d > owed[0].date) : [];
      const n = wk.left.length;
      return `${owed.length ? `<p class="muted small">Falta repor: ${others.length ? `${esc(dayName(owed[0].day))} ${listOf([owed[0].date, ...others].map(when), 'ou')}` : listOf(owed.map((u) => `${esc(dayName(u.day))} ${when(u.date)}`), 'e')}.</p>` : ''}${n ? `<p class="muted small">${n === 1 ? 'Um treino já não cabe' : `${n} treinos já não cabem`} nesta semana: a próxima começa por aí.</p>` : ''}`;
    })()}
    ${goalMeters(E.goals(), true)}
    ${(() => {
      const sw = E.sleepWeek(today);
      if (!sw.logged) return '';
      const parts = [[sw.ge8, '8 h ou mais'], [sw['7to8'], 'entre 7 e 8 h'], [sw.lt7, 'menos de 7 h']].filter(([n]) => n).map(([n, l]) => `${n} ${n === 1 ? 'noite' : 'noites'} com ${l}`);
      return `<p class="muted small">Sono esta semana: ${parts.join(', ')}.</p>`;
    })()}
    ${(() => { const n = E.recoveryDays(today).length; return n ? `<p class="muted small">Recuperação ativa esta semana: ${n} ${plural(n, 'dia', 'dias')}.</p>` : ''; })()}
    <a class="link" href="#/progresso">Ver progresso</a>
  </section>`;
  html += `</div>`;
  html += mealsPanel();

  root.innerHTML = html;
  bindProtein(root, today);
  bindMeals(root);

  root.addEventListener('click', async (e) => {
    const prev = e.target.closest('[data-preview]');
    if (prev) {
      const [pl, d] = prev.dataset.preview.split(':');
      chosenPlace = pl;
      chosenDay = d;
      rerender();
      const det = document.querySelector('.next-details');
      if (det) det.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const placeBtn = e.target.closest('[data-place]');
    if (placeBtn) {
      chosenPlace = placeBtn.dataset.place;
      chosenDay = null;
      rerender();
      return;
    }
    const dayBtn = e.target.closest('[data-day]');
    if (dayBtn) {
      chosenDay = dayBtn.dataset.day;
      rerender();
      return;
    }
    const act = e.target.closest('[data-act]');
    if (!act) return;
    const a = act.dataset.act;
    if (a === 'start') {
      local.active = E.buildSession(day, { deload: deloadOn });
      local.active.ctx = E.sessionContext({ day, place, suggestedDay: next, suggestedPlace: autoPlace });
      persistLocal();
      requestWakeLock();
      navigate('#/treino');
    } else if (a === 'stale-discard') {
      const n = openActive ? openActive.exercises.reduce((x, en) => x + en.sets.filter((st) => st.done && st.kind !== 'warm').length, 0) : 0;
      if (n && !(await confirmDialog(`Descartar este treino? As ${n} séries feitas perdem-se.`, { ok: 'Descartar', danger: true }))) return;
      local.active = null;
      persistLocal();
      stopRest();
      releaseWakeLock();
      toast('Treino aberto descartado');
      rerender();
      applyPendingUpdate();
    } else if (a === 'skip-today') {
      if (await askReason(today, { skip: true })) rerender();
    } else if (a === 'unskip') {
      remove('days', today);
      rerender();
    } else if (a === 'miss-reason') {
      if (await askReason(act.dataset.date)) { toast('Motivo guardado'); rerender(); }
    } else if (a === 'miss-none') {
      const d = act.dataset.date;
      put('days', d, { date: d, plan: E.planFor(d), reason: 'sem-motivo', note: '', missed: true, skip: false, decidedAt: now() });
      rerender();
    } else if (a === 'day-image') {
      const d = act.closest('[data-log-date]')?.dataset.logDate || today;
      act.disabled = true;
      try {
        const { openDayImage } = await import('./story.js'); // só faz falta aqui
        await openDayImage(d, d === today ? 'do dia' : `de ${dayWord(d)}`);
      } catch (err) {
        console.error(err);
        toast('Não foi possível criar a imagem');
      }
      act.disabled = false;
    } else if (a === 'sleep-band') {
      const d = act.closest('[data-log-date]')?.dataset.logDate || today;
      const h = E.habitsFor(d);
      const v = act.dataset.v;
      const off = E.sleepBand(h) === v;
      const keepHours = !off && h.sleep !== null && h.sleep !== undefined && E.bandForHours(h.sleep) === v;
      put('habits', d, { ...h, sleepBand: off ? null : v, sleepOk: off ? null : v !== 'lt7', sleep: keepHours ? h.sleep : null, sleepAt: off ? null : now() });
      rerender();
    } else if (a === 'wrist-mob') {
      const d = act.closest('[data-log-date]')?.dataset.logDate || today;
      const h = E.habitsFor(d);
      put('habits', d, { ...h, wristMob: !h.wristMob });
      rerender();
    } else if (a === 'recovery') {
      const d = act.closest('[data-log-date]')?.dataset.logDate || today;
      const h = E.habitsFor(d);
      put('habits', d, { ...h, recovery: h.recovery === act.dataset.v ? null : act.dataset.v });
      rerender();
    } else if (a === 'creatine') {
      const d = act.closest('[data-log-date]')?.dataset.logDate || today;
      const h = E.habitsFor(d);
      put('habits', d, { ...h, creatine: !h.creatine });
      rerender();
    } else if (a === 'bw-edit') {
      // O peso antigo só sai quando guardares o novo (antes apagava-se logo, e se não acabasses o dia ficava sem peso)
      editBw = act.closest('[data-log-date]')?.dataset.logDate || today;
      rerender();
      document.querySelector('[data-form="bw"] input')?.select();
    } else if (a === 'bw-cancel') {
      editBw = null;
      rerender();
    } else if (a === 'deload-on') {
      const wk = weekStart(today);
      put('deloadWeeks', wk, { week: wk, on: true });
      toast('Semana de deload ativada');
      rerender();
    } else if (a === 'deload-off') {
      const wk = weekStart(today);
      put('deloadWeeks', wk, { week: wk, on: false });
      rerender();
    } else if (a === 'sync-retry') {
      act.disabled = true;
      act.textContent = 'A sincronizar…';
      syncNow().then((r) => { toast(r.ok ? 'Sincronizado' : `Ainda não deu: ${r.reason}`, { timeout: 6000 }); rerender(); });
    } else if (a === 'general-reminder-done') {
      const r = get('reminders', act.dataset.id);
      if (r) put('reminders', r.id, { ...r, dismissedAt: now() });
      toast('Lembrete escondido.');
      rerender();
    } else if (a === 'deload-dismiss') {
      local.dismissDeload = weekStart(today);
      persistLocal();
      rerender();
    }
  });

  root.addEventListener('submit', (e) => {
    const f = e.target.closest('[data-form="bw"]');
    if (!f) return;
    e.preventDefault();
    const kg = parseNum(f.kg.value);
    if (!kg || kg < 30 || kg > 250) {
      toast('Escreve o peso em kg, por exemplo 64,2');
      return;
    }
    const d = f.closest('[data-log-date]')?.dataset.logDate || today;
    editBw = null;
    put('bodyweight', d, E.bodyweightRecord(d, kg, d === today ? 'hoje' : 'registo atrasado'));
    toast(d === today ? 'Peso guardado' : `Peso de ${dayWord(d)} guardado`);
    rerender();
  });
}

// ---------- Configuração inicial ----------
export function renderOnboarding(root) {
  const S = E.S();
  const b = S.baseline;
  root.innerHTML = `
  <div class="onboard">
    <div class="onboard-mark">${barbellSVG(platesFor(80, 20, [25, 20, 15, 10, 5, 2.5, 1.25]))}</div>
    <h1 class="onboard-title">Forja</h1>
    <p class="onboard-lead">O teu plano para o muscle-up e para os 100 kg no bench press. Confirma o ponto de partida; os pesos de cada treino são calculados a partir daqui.</p>
    <section class="panel">
      <h2 class="panel-title">Já usas a Forja noutro dispositivo?</h2>
      <p class="muted">Não preenchas nada: liga a sincronização e os teus dados aparecem aqui.</p>
      <a class="btn primary block" href="#/mais/sync">Ligar aos meus dados</a>
    </section>
    <form class="form" data-form="onboard">
      <fieldset>
        <legend>Bench press: a tua melhor série recente</legend>
        <div class="field-row">
          <label class="field"><span>Peso</span><span class="with-unit"><input name="w" inputmode="decimal" value="${fmtNum(b.bench.w)}" class="input num"><i>kg</i></span></label>
          <label class="field"><span>Reps</span><input name="reps" inputmode="numeric" value="${b.bench.reps}" class="input num"></label>
          <label class="field"><span>Esforço (RPE)</span>
            <select name="rpe" class="input">${[10, 9.5, 9, 8.5, 8, 7].map((r) => `<option value="${r}" ${r === b.bench.rpe ? 'selected' : ''}>${fmtNum(r)}${r === 10 ? ' (máximo)' : ''}</option>`).join('')}</select>
          </label>
        </div>
      </fieldset>
      <div class="field-row">
        <label class="field"><span>Pull-ups seguidos</span><input name="pullups" inputmode="numeric" value="${b.pullups}" class="input num"></label>
        <label class="field"><span>Peso corporal</span><span class="with-unit"><input name="bw" inputmode="decimal" value="${fmtNum(b.bw)}" class="input num"><i>kg</i></span></label>
      </div>
      <div class="field"><span>O ginásio tem discos de 1,25 kg?</span>${segmented('small', [{ value: 'yes', label: 'Sim' }, { value: 'no', label: 'Não, o mais pequeno é 2,5 kg' }], S.plates.includes(1.25) ? 'yes' : 'no')}</div>
      <p class="muted small">Plano semanal por defeito: 4 treinos (Supera à segunda e quarta, Estádio à terça e quinta). Se faltares a algum, é esse que a app pede a seguir; o que não couber até quinta repões na sexta (só no Supera, à hora de almoço), no sábado ou no domingo. Sem faltas, esses dias são opcionais. Mudas em Mais → Definições.</p>
      <button class="btn secondary block big">Começar do zero</button>
    </form>
  </div>`;

  root.querySelector('[data-form="onboard"]').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target;
    const w = parseNum(f.w.value);
    const reps = parseNum(f.reps.value);
    const bw = parseNum(f.bw.value);
    const pullups = parseNum(f.pullups.value) || 0;
    if (!w || !reps || reps > 20) return toast('Confirma o peso e as reps do bench press.');
    if (!bw || bw < 30) return toast('Confirma o teu peso corporal.');
    const today = todayISO();
    const plates = f.small.value === 'yes' ? [25, 20, 15, 10, 5, 2.5, 1.25] : [25, 20, 15, 10, 5, 2.5];
    setSettings({
      onboarded: true,
      plates,
      baseline: { date: today, bench: { w, reps, rpe: Number(f.rpe.value) }, pullups, bw },
    }, { initial: true });
    put('bodyweight', today, E.bodyweightRecord(today, bw, 'inicio'), { auto: true });
    toast(`Pronto. 1RM estimado de partida: ${fmt1(E.e1rm(w, reps, Number(f.rpe.value)))} kg`, { timeout: 5000 });
    navigate('#/hoje');
  });
}

export { plural };
