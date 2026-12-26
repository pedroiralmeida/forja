// Treino em curso, edição de sessões passadas e detalhe de uma sessão
import { EX, DAYS, BAND_LEVELS, PAIN_SPOTS, CONDITIONS, PLACES, WEEKDAYS } from './data.js';
import * as E from './engine.js';
import { local, persistLocal, put, get, remove, syncNow, list, fetchRepoBlob, setSettings, whenSaved } from './store.js';
import {
  icons, navigate, rerender, toast, modal, confirmDialog, header, startRest, stopRest, unlockAudio, releaseWakeLock, requestWakeLock, applyPendingUpdate, remember, restore,
} from './ui.js';
import { barbellSVG, platesFor, plateText } from './plates.js';
import { resetChosenDay } from './view-today.js';
import { esc, fmtNum, fmt1, fmtDate, fmtDateLong, fmtDuration, parseNum, now, debounce, todayISO, weekday } from './util.js';

const RPES = [6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10];
let editing = null; // cópia de uma sessão passada em edição
const openCues = new Set();
const openDemo = new Set();

// Vídeo de exemplo: só o excerto certo do YouTube, e só carrega quando se carrega no ▶ (poupa dados no Estádio)
function demoHTML(d) {
  const q = `start=${d.start}&end=${d.end}&autoplay=1&mute=1&playsinline=1&rel=0&modestbranding=1`;
  return `<div class="demo">
    <iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(d.yt)}?${q}" title="Vídeo de exemplo" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>
    <div class="demo-bar"><button class="btn secondary small" data-act="demo-again">Ver outra vez</button><span class="muted small">${esc(d.credit || 'YouTube')}</span></div>
  </div>`;
}
let clockTimer = null;

const saveActive = debounce(() => persistLocal(), 300);

function fmtIn(v) {
  return v === null || v === undefined ? '' : String(v).replace('.', ',');
}

function setLabels(entry) {
  let n = 0;
  return entry.sets.map((s) => {
    if (s.kind === 'warm') return 'Aq';
    if (s.kind === 'top') return 'P';
    n++;
    return String(n);
  });
}

// Bandas: as do Pedro (Definições) e, se a série tiver uma antiga que já não está na lista, essa também
function bandOptions(s, withNone) {
  const labels = E.bandList().map((b) => b.label);
  if (s.band && !labels.includes(s.band)) labels.push(s.band);
  return `${withNone ? `<option value="" ${s.band ? '' : 'selected'}>corpo</option>` : ''}${labels.map((l) => `<option value="${esc(l)}" ${s.band === l ? 'selected' : ''}>banda ${esc(l)}</option>`).join('')}<option value="__new">+ nova banda…</option>`;
}

function weightCell(kind, s) {
  if (kind === 'bodyweight') return `<select data-f="assist" class="cell-input assist ${s.band ? 'has-band' : ''}" aria-label="Com ou sem banda elástica">${bandOptions(s, true)}</select>`;
  if (kind === 'hold') return '<span class="cell-static">barra</span>';
  if (kind === 'band') {
    return `<select data-f="band" class="cell-input" aria-label="Banda">${bandOptions(s, false)}</select>`;
  }
  const unit = kind === 'weighted_bw' ? '+kg' : 'kg';
  return `<label class="cell"><input data-f="w" inputmode="decimal" autocomplete="off" class="cell-input num" value="${fmtIn(s.w)}" placeholder="—" aria-label="Peso"><span class="unit">${unit}</span></label>`;
}

// Juntar uma banda nova (fica nas Definições, para todos os treinos e dispositivos)
async function addBand() {
  let wrap = null;
  const ok = await modal({
    title: 'Nova banda elástica',
    body: `<p class="muted small">Escreve quanto ajuda (em kg, como vem na banda) e, se quiseres, um nome (por exemplo, a cor).</p>
      <label class="field"><span>Ajuda</span><span class="with-unit"><input name="kg" inputmode="decimal" class="input num" placeholder="15"><i>kg</i></span></label>
      <label class="field"><span>Nome (opcional)</span><input name="name" class="input" placeholder="por exemplo: verde"></label>`,
    actions: [{ label: 'Cancelar', value: false, kind: 'ghost' }, { label: 'Juntar banda', value: true, kind: 'primary', fn: (w) => { wrap = w; } }],
    onMount: (w) => { wrap = w; },
  });
  if (!ok || !wrap) return null;
  const kg = parseNum(wrap.querySelector('[name="kg"]').value);
  const name = wrap.querySelector('[name="name"]').value.trim();
  if (kg === null && !name) { toast('Escreve pelo menos os kg ou um nome.'); return null; }
  const label = [kg !== null ? `${fmtNum(kg)} kg` : '', name].filter(Boolean).join(' ');
  const bands = E.bandList();
  if (!bands.some((b) => b.label === label)) {
    setSettings({ bands: [...bands, { id: 'b' + Date.now().toString(36), label, kg: kg ?? null, addedOn: todayISO() }] });
    toast(`Banda de ${label} juntada`);
  }
  return label;
}

function setRow(entry, s, si, ei, label, kind) {
  const warm = s.kind === 'warm';
  return `<div class="set ${s.done ? 'done' : ''} k-${s.kind}" data-e="${ei}" data-s="${si}">
    <span class="set-label ${s.kind === 'top' ? 'top' : ''}" title="${warm ? 'Aquecimento' : s.kind === 'top' ? 'Série principal' : ''}">${label}</span>
    ${weightCell(kind, s)}
    <label class="cell"><input data-f="reps" inputmode="numeric" autocomplete="off" class="cell-input num" value="${fmtIn(s.reps)}" placeholder="${esc(s.tReps || '')}" aria-label="${kind === 'hold' ? 'Segundos' : 'Reps'}"><span class="unit">${kind === 'hold' ? 's' : 'reps'}</span></label>
    ${warm || kind === 'hold'
      ? `<span class="cell-static muted">${warm ? 'aquec.' : ''}</span>`
      : `<select data-f="rpe" class="cell-input rpe ${s.rpe === null || s.rpe === undefined ? 'is-empty' : ''}" aria-label="RPE"><option value="">RPE</option>${RPES.map((r) => `<option value="${r}" ${s.rpe === r ? 'selected' : ''}>${fmtNum(r)}</option>`).join('')}</select>`}
    <button class="done-btn" data-act="done" aria-label="Série feita" aria-pressed="${!!s.done}">${icons.check}</button>
  </div>`;
}

// Nota no início do treino: como fazer as séries e como funciona a progressão.
// Aberta nos primeiros treinos; depois fica fechada (toca para abrir).
// Aquecimento de cada sítio: lista para ir marcando (fica guardada no treino)
const WARMUPS = {
  estadio: [
    { id: 'pulsos', text: 'Pulsos: roda-os 10 vezes para cada lado. Depois apoia as mãos no chão (dedos para a frente e depois para trás) e balança devagar 10 vezes.' },
    { id: 'ombros', text: 'Ombros: 2 × 15 band pull-aparts (banda à frente do peito, braços esticados, abre para os lados) e 10 rotações de braços.' },
    { id: 'flexoes', text: '5 flexões com as mãos debaixo dos ombros e os braços a roçar nas costelas: no fundo, os cotovelos apontam para trás. É a posição dos cotovelos no fundo do dip e na transição do muscle-up.' },
    { id: 'hang', text: 'Dead hang de 20 a 30 s, com os ombros para baixo (afastados das orelhas) e os braços esticados.' },
    { id: 'scap', text: '5 scapular pulls: pendurado, puxa os ombros para baixo sem dobrar os braços.' },
    { id: 'pullups', text: '3 a 4 pull-ups fáceis e a ritmo normal, longe do limite, para acertar a forma: ombros para baixo, cotovelos até às costelas, corpo um pouco inclinado para trás. As reps rápidas e explosivas só vêm depois.' },
    { id: 'magnesio', text: 'Magnésio nas mãos e 2 a 3 minutos de descanso antes da primeira série.' },
  ],
  supera: [
    { id: 'geral', text: '3 a 5 minutos para aquecer o corpo: bicicleta, remo ou passadeira.' },
    { id: 'pulsos', text: 'Pulsos: roda-os 10 vezes para cada lado.' },
    { id: 'ombros', text: 'Ombros: 2 × 15 band pull-aparts ou face pulls leves, e 10 rotações de braços.' },
    { id: 'series', text: 'No bench press, faz as séries de aquecimento que a app mostra antes das séries a sério.' },
  ],
};

function placeOf(session) {
  return (DAYS[session.day] && DAYS[session.day].place) || 'supera';
}

function warmupCard(session) {
  const items = WARMUPS[placeOf(session)] || [];
  if (!items.length) return '';
  const done = new Set((session.warmup && session.warmup.done) || []);
  const all = items.every((x) => done.has(x.id));
  return `<details class="howto warmup" data-keep="warmup" ${all ? '' : 'open'}>
    <summary>${all ? 'Aquecimento feito' : `Aquecimento, 5 a 8 min (${done.size} de ${items.length})`}</summary>
    <ul class="warmup-list">${items.map((x) => `<li><label class="field-check"><input type="checkbox" data-act="warmup" data-id="${x.id}" ${done.has(x.id) ? 'checked' : ''}> <span>${esc(x.text)}</span></label></li>`).join('')}</ul>
  </details>`;
}

function howToSets(session) {
  const open = E.sessions().length < 4;
  if (placeOf(session) === 'estadio') {
    return `<details class="howto" data-keep="howto" ${open ? 'open' : ''}>
    <summary>Como fazer as séries</summary>
    <ul>
      <li><strong>Bloco de muscle-up primeiro, ainda fresco:</strong> aqui conta a qualidade, não o número. Cada rep limpa e rápida; quando uma rep sair mais lenta ou pior, a série acabou. Nunca até à falha. Descansa 2 a 3 minutos entre séries.</li>
      <li><strong>Pull-ups, dips e leg raises:</strong> cada série vai até RPE 8 a 9, ou seja, paras quando ainda conseguias mais 1 ou 2 reps. As reps vão ficar iguais ou descer um pouco de série para série (por exemplo 8, 7, 7, 6). É normal: é o cansaço a acumular.</li>
      <li><strong>Negatives e slow eccentric pull-ups: nunca até à falha.</strong> Nas negatives sobes para cima da barra com um salto e fazes só as reps marcadas, mesmo que a descida esteja fácil. Nas slow eccentric o esforço conta-se pela subida: para quando a subida já estiver lenta e só conseguirias mais 1 ou 2, mesmo que só saiam 3 ou 4 reps.</li>
      <li><strong>Duração:</strong> o treino deve ficar perto dos 60 minutos. Se passar muito disso, é sinal de que estás a ir à falha ou a descansar demais.</li>
      <li><strong>Teste de máximo de pull-ups:</strong> só de 4 em 4 semanas, mais ou menos (a app avisa). Não faças séries até à falha fora disso.</li>
      <li><strong>A progressão é entre treinos:</strong> é tudo com o peso do corpo, por isso o que sobe são as reps. Tenta +1 rep na mesma série da vez anterior. Quando chegares ao topo da gama em todas as séries, a app sugere uma variante mais difícil (por exemplo, archer pull-ups).</li>
      <li><strong>Isometrias</strong> (false grip hang, dead hang): regista os segundos que aguentaste.</li>
      <li><strong>Técnica:</strong> pernas sempre juntas e corpo firme, sem balanço. O botão (i) de cada exercício tem as dicas.</li>
      <li><strong>Regista o que fizeste de facto:</strong> reps e RPE. Se um exercício não correr bem ou doer, escreve na nota.</li>
    </ul>
  </details>`;
  }
  return `<details class="howto" data-keep="howto" ${open ? 'open' : ''}>
    <summary>Como fazer as séries</summary>
    <ul>
      <li><strong>Esforço:</strong> cada série vai até RPE 8 a 9, ou seja, paras quando ainda conseguias mais 1 ou 2 reps. A primeira série também: não te poupes para as outras. No bench press segue o RPE escrito no exercício (série principal a RPE 8, as seguintes a RPE 7); os aquecimentos são leves.</li>
      <li><strong>Mesmo peso em todas as séries</strong> (fora o bench press do A, que tem uma série principal mais pesada). As reps vão ficar iguais ou descer um pouco (por exemplo 10, 9, 8, 8). É normal: é o cansaço a acumular.</li>
      <li><strong>A progressão é entre treinos:</strong> cada série compara-se com a mesma série da vez anterior. Com o mesmo peso e o mesmo esforço, tenta +1 rep. Quando chegares ao topo da gama em todas as séries, a app sobe o peso.</li>
      <li><strong>Escolher o peso (primeira vez):</strong> se passares do topo da gama e ainda estiveres longe de RPE 8, sobe na série seguinte; se não chegares ao mínimo, baixa.</li>
      <li><strong>Descanso:</strong> respeita o temporizador, que arranca ao marcar a série. Se as reps caírem muito de uma série para a outra, descansa mais.</li>
      <li><strong>Regista o que fizeste de facto:</strong> peso, reps e RPE. O botão (i) de cada exercício tem as dicas de técnica.</li>
    </ul>
  </details>`;
}

// Tentativa combinada (entry.attempt, ver BENCH_NEXT_TOP): a seguir ao último aquecimento, a app pergunta pelo pulso, e é a
// resposta que decide se a série pesada se faz hoje
function wristAsk(entry, session) {
  const a = entry.attempt;
  if (!a || !a.wrist || entry.sets.some((x) => x.kind === 'top' && x.done)) return '';
  const check = entry.sets.findLast((x) => x.kind === 'warm');
  const kg = `${fmtNum(a.w)} kg`;
  const to = entry.wrist === 'stop' ? E.attemptMovesTo(a, session.date) : null;
  const text = {
    ok: `Podes fazer os <strong>${kg} × ${a.reps}</strong>, com spotter. Descansa 3 minutos antes.`,
    stop: `Hoje não faças os ${kg}. ${to ? `Passam para <strong>${WEEKDAYS[weekday(to)].toLowerCase()}, ${fmtDate(to)}</strong>.` : `Até ${fmtDate(a.until)} já não há outro Supera no plano: ficam para quando o pulso estiver bem.`} O resto do bench press, só se o pulso não passar de ${a.wrist} em 10.`,
  }[entry.wrist] || '';
  return `<div class="ask ${entry.wrist || (check && check.done ? 'now' : '')}" role="group" aria-label="Pulso">
    <p><strong>Pulso nos ${fmtNum(a.check)} kg: quanto incomodou, de 0 a 10?</strong></p>
    <div class="chips">${[['ok', `Até ${a.wrist}`], ['stop', `${a.wrist + 1} ou mais`]].map(([v, label]) => `<button class="chip ${entry.wrist === v ? 'on' : ''}" data-act="wrist" data-v="${v}" aria-pressed="${entry.wrist === v}">${label}</button>`).join('')}</div>
    ${text ? `<p>${text}</p>` : ''}
  </div>`;
}

// No resumo de um treino: a tentativa que o pulso travou
export function attemptNote(entry) {
  const a = entry.attempt;
  if (!a || entry.wrist !== 'stop' || entry.sets.some((x) => x.kind === 'top')) return '';
  return `<p class="muted small">Pulso a ${a.wrist + 1} ou mais em 10 nos ${fmtNum(a.check)} kg: os ${fmtNum(a.w)} kg ficaram para outro dia.</p>`;
}

function entryCard(entry, ei, session, mode) {
  const info = E.exInfo(entry.ex, entry);
  const kind = info.kind;
  const slot = E.slotById(entry.slotId);
  const anyDone = entry.sets.some((s) => s.done);
  const alts = slot && !entry.added && slot.mode !== 'skill' && info.alts && info.alts.length && !anyDone ? info.alts : null;
  const firstWork = entry.sets.find((s) => s.kind !== 'warm');
  const showBar = kind === 'barbell' && firstWork && firstWork.w;
  const S = E.S();
  const labels = setLabels(entry);
  const allDone = entry.sets.length && entry.sets.every((s) => s.done);
  const tgtRpe = firstWork && firstWork.tRPE ? `, RPE ${fmtNum(firstWork.tRPE)}` : '';
  const plates = showBar ? platesFor(firstWork.w, S.bar, S.plates) : null;
  const ask = mode === 'active' ? wristAsk(entry, session) : '';
  const askAfter = entry.sets.findLastIndex((s) => s.kind === 'warm');
  return `<section class="ex-card ${allDone ? 'all-done' : ''}" data-card="${ei}">
    <header class="ex-head">
      <div class="ex-title">
        <h3>${esc(info.name)}</h3>
        <p class="ex-sub">${esc(entry.target || '')}${entry.mode === 'top_backoff' ? '' : tgtRpe}${info.note ? ` <span class="muted">(${esc(info.note)})</span>` : ''}</p>
      </div>
      <div class="ex-tools">
        ${info.demo ? `<button class="icon-btn" data-act="demo" aria-label="Ver exemplo" aria-expanded="${openDemo.has(entry.key)}">${icons.play}</button>` : ''}
        ${info.cues && info.cues.length ? `<button class="icon-btn" data-act="cues" aria-label="Técnica" aria-expanded="${openCues.has(entry.key)}">${icons.info}</button>` : ''}
        ${alts ? `<button class="icon-btn" data-act="swap" aria-label="Trocar exercício">${icons.swap}</button>` : ''}
        ${!anyDone ? `<button class="icon-btn" data-act="remove-ex" aria-label="Remover exercício">${icons.trash}</button>` : ''}
        ${ei > 0 ? `<button class="icon-btn" data-act="move-up" aria-label="Fazer mais cedo">${icons.up}</button>` : ''}
        ${ei < session.exercises.length - 1 ? `<button class="icon-btn" data-act="move-down" aria-label="Fazer mais tarde">${icons.down}</button>` : ''}
      </div>
    </header>
    ${mode === 'active' ? E.remindersFor(entry.ex, session.date)
    // Cada lembrete só aparece no primeiro exercício do treino a que se aplica
    .filter((r) => !session.exercises.slice(0, ei).some((x) => (r.ex || []).includes(x.ex)))
    .map((r) => `
      <div class="reminder" role="note">
        <strong>Lembrete${r.title ? `: ${esc(r.title)}` : ''}</strong>
        <ul>${(r.items || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        <button class="link" data-act="reminder-done" data-id="${esc(r.id)}">Já não preciso deste lembrete</button>
      </div>`).join('') : ''}
    ${info.demo && openDemo.has(entry.key) ? demoHTML(info.demo) : ''}
    ${openCues.has(entry.key) ? `<ul class="cues">${info.cues.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}
    ${entry.note ? `<p class="ex-note">${esc(entry.note)}</p>` : ''}
    ${showBar ? `<div class="ex-bar">${barbellSVG(plates)}<span class="plate-text">${esc(plateText(plates))}</span></div>` : ''}
    <div class="sets">
      <div class="set set-head" aria-hidden="true"><span>Série</span><span>${kind === 'band' ? 'Banda' : kind === 'bodyweight' || kind === 'hold' ? '' : 'Peso'}</span><span>${kind === 'hold' ? 'Segundos' : 'Reps'}</span><span>${kind === 'hold' ? '' : 'RPE'}</span><span></span></div>
      ${askAfter < 0 ? ask : ''}${entry.sets.map((s, si) => setRow(entry, s, si, ei, labels[si], kind) + (si === askAfter ? ask : '')).join('')}
    </div>
    <div class="ex-foot">
      <button class="btn ghost small" data-act="add-set">${icons.plus} Série</button>
      ${entry.sets.length ? `<button class="btn ghost small" data-act="remove-set">${icons.minus} Série</button>` : ''}
    </div>
  </section>`;
}

// No fim do treino: os melhores para juntar, com um toque, e o botão para escolher outro
function addPanel(session, mode) {
  const top = mode === 'active' ? E.exerciseIdeas(session).top.slice(0, 3) : [];
  const more = `<button class="btn secondary block" data-act="add-ex">${icons.plus} ${top.length ? 'Escolher outro' : 'Adicionar exercício'}</button>`;
  return top.length ? `<section class="add-panel"><h3>Juntar um exercício</h3>
      <div class="chips">${top.map((i) => `<button class="chip" data-act="add-quick" data-ex="${i.ex}">${icons.plus} ${esc(i.name)}</button>`).join('')}</div>${more}</section>` : more;
}

function getSession(mode) {
  return mode === 'edit' ? editing : local.active;
}

function save(mode) {
  if (mode === 'active') saveActive();
}

export function startEdit(id) {
  const s = get('sessions', id);
  if (!s) return false;
  editing = structuredClone(s);
  return true;
}

export function renderWorkout(root, { mode = 'active', id } = {}) {
  if (mode === 'edit' && (!editing || editing.id !== id)) {
    if (!startEdit(id)) return navigate('#/historico');
  }
  const session = getSession(mode);
  if (!session) return navigate('#/hoje');
  if (mode === 'active') requestWakeLock();
  const tpl = DAYS[session.day];
  const title = E.dayTitle(session.day);

  const draw = () => {
    const kept = remember(root);
    root.innerHTML = `
      <header class="vhead wk-head">
        ${mode === 'edit' ? `<a class="icon-btn back" href="#/sessao/${session.id}" aria-label="Voltar">${icons.back}</a>` : ''}
        <div class="vhead-text">
          <h1>${esc(title)}</h1>
          <p class="vhead-sub">${mode === 'edit' ? 'A editar: ' + esc(fmtDateLong(session.date)) : `<span data-clock>${fmtDuration(Date.now() - session.startedAt)}</span>${session.deload ? ', semana de deload' : ''}`}</p>
        </div>
        <button class="icon-btn" data-act="add-ex" aria-label="Adicionar exercício">${icons.plus}</button>
        ${mode === 'active' ? `<button class="btn ghost small" data-act="discard">Descartar</button>` : ''}
      </header>
      ${mode === 'active' ? warmupCard(session) + howToSets(session) : ''}
      <div class="ex-list">
        ${session.exercises.map((e, i) => entryCard(e, i, session, mode)).join('')}
      </div>
      ${addPanel(session, mode)}
      <label class="field notes-field"><span>Notas do treino</span><textarea data-notes class="input" rows="2" placeholder="Como te sentiste, dores, o que mudar">${esc(session.notes || '')}</textarea></label>
      <button class="btn primary block big" data-act="finish">${mode === 'edit' ? 'Guardar alterações' : 'Terminar treino'}</button>`;
    restore(root, kept);
  };
  draw();

  if (clockTimer) clearInterval(clockTimer);
  if (mode === 'active') {
    clockTimer = setInterval(() => {
      const c = document.querySelector('[data-clock]');
      if (!c || !local.active) { clearInterval(clockTimer); return; }
      c.textContent = fmtDuration(Date.now() - local.active.startedAt);
    }, 15000);
  }

  const redrawCard = (ei) => {
    const card = root.querySelector(`[data-card="${ei}"]`);
    if (card) card.outerHTML = entryCard(session.exercises[ei], ei, session, mode);
  };

  const updateField = (el) => {
    const row = el.closest('.set');
    if (!row) return;
    const entry = session.exercises[Number(row.dataset.e)];
    const s = entry.sets[Number(row.dataset.s)];
    const f = el.dataset.f;
    if (f === 'w') { s.w = parseNum(el.value); s.auto = false; }
    else if (f === 'reps') s.reps = parseNum(el.value);
    else if (f === 'rpe') { s.rpe = parseNum(el.value); el.classList.toggle('is-empty', s.rpe === null); }
    else if (f === 'band' || f === 'assist') {
      if (el.value === '__new') {
        const before = s.band || '';
        el.value = before;
        addBand().then((label) => {
          if (label) { s.band = label; const b = E.bandList().find((x) => x.label === label); if (b) s.bandKg = b.kg; }
          save(mode);
          redrawCard(Number(row.dataset.e));
        });
        return;
      }
      if (el.value) {
        s.band = el.value;
        const b = E.bandList().find((x) => x.label === el.value);
        if (b) s.bandKg = b.kg;
      } else {
        delete s.band;
        delete s.bandKg;
      }
      el.classList.toggle('has-band', !!el.value);
    }
    save(mode);
  };

  root.addEventListener('input', (e) => {
    if (e.target.matches('[data-f]')) updateField(e.target);
    if (e.target.matches('[data-notes]')) { session.notes = e.target.value; save(mode); }
  });
  root.addEventListener('change', (e) => {
    if (e.target.matches('select[data-f]')) updateField(e.target);
  });
  root.addEventListener('focusin', (e) => {
    if (e.target.matches('input.cell-input')) setTimeout(() => e.target.select && e.target.select(), 0);
  });

  root.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    const card = btn.closest('[data-card]');
    const ei = card ? Number(card.dataset.card) : null;
    const entry = ei !== null ? session.exercises[ei] : null;

    if (act === 'warmup') {
      const done = new Set((session.warmup && session.warmup.done) || []);
      if (btn.checked) done.add(btn.dataset.id); else done.delete(btn.dataset.id);
      session.warmup = { done: [...done], at: session.warmup?.at || Date.now() };
      persistLocal();
      const items = WARMUPS[placeOf(session)] || [];
      const det = btn.closest('details');
      const all = items.every((x) => done.has(x.id));
      if (det) det.querySelector('summary').textContent = all ? 'Aquecimento feito' : `Aquecimento, 5 a 8 min (${done.size} de ${items.length})`;
      if (all && det) det.open = false;
      return;
    }
    if (act === 'done') {
      const row = btn.closest('.set');
      const s = entry.sets[Number(row.dataset.s)];
      const info = E.exInfo(entry.ex, entry);
      if (!s.done) {
        if (E.usesWeight(info.kind) && info.kind !== 'weighted_bw' && (s.w === null || s.w === undefined)) {
          toast('Escreve o peso desta série primeiro.');
          row.querySelector('[data-f="w"]')?.focus();
          return;
        }
        if (s.reps === null || s.reps === undefined) {
          toast('Escreve as reps que fizeste (0 se falhaste).');
          row.querySelector('[data-f="reps"]')?.focus();
          return;
        }
        if (info.kind === 'weighted_bw' && (s.w === null || s.w === undefined)) s.w = 0;
        s.done = true;
        s.doneAt = now();
        if (mode === 'active') {
          unlockAudio();
          const remaining = session.exercises.some((x) => x.sets.some((y) => !y.done));
          if (remaining && s.kind !== 'warm') startRest(E.restFor(entry.ex), info.name);
          // Antes de uma tentativa perto do máximo descansa-se mais do que entre aquecimentos
          else if (remaining && s.kind === 'warm') startRest(entry.attempt && s.w >= entry.attempt.check ? 180 : 60, 'aquecimento');
        }
        if (entry.mode === 'top_backoff' && s.kind === 'top') {
          const slot = E.slotById(entry.slotId);
          if (slot) {
            const nw = E.backoffWeight(slot, entry.ex, s);
            let changed = false;
            entry.sets.forEach((b) => {
              if (b.kind === 'back' && !b.done && b.auto !== false && b.w !== nw) { b.w = nw; changed = true; }
            });
            if (s.rpe === null || s.rpe === undefined) toast('Marca o RPE da série principal para afinar as séries seguintes.', { timeout: 4500 });
            else if (changed) toast(`Séries seguintes ajustadas para ${fmtNum(nw)} kg`);
          }
        }
      } else {
        s.done = false;
      }
      save(mode);
      redrawCard(ei);
    } else if (act === 'wrist') {
      E.answerWrist(entry, btn.dataset.v);
      save(mode);
      redrawCard(ei);
    } else if (act === 'add-set') {
      const last = entry.sets[entry.sets.length - 1];
      const base = last ? { ...last } : { kind: 'work', w: null, reps: null };
      entry.sets.push({ ...base, kind: base.kind === 'top' || base.kind === 'warm' ? 'back' : base.kind, done: false, rpe: null, auto: false });
      save(mode);
      redrawCard(ei);
    } else if (act === 'remove-set') {
      let idx = -1;
      for (let i = entry.sets.length - 1; i >= 0; i--) if (!entry.sets[i].done) { idx = i; break; }
      if (idx < 0) idx = entry.sets.length - 1;
      entry.sets.splice(idx, 1);
      save(mode);
      redrawCard(ei);
    } else if (act === 'reminder-done') {
      const r = get('reminders', btn.dataset.id);
      if (r) put('reminders', r.id, { ...r, dismissedAt: now() });
      session.exercises.forEach((x, i) => { if (x.ex === entry.ex || (r && (r.ex || []).includes(x.ex))) redrawCard(i); });
      toast('Lembrete escondido. Continua no histórico.');
    } else if (act === 'demo') {
      if (openDemo.has(entry.key)) openDemo.delete(entry.key); else openDemo.add(entry.key);
      redrawCard(ei);
    } else if (act === 'demo-again') {
      redrawCard(ei);
    } else if (act === 'cues') {
      if (openCues.has(entry.key)) openCues.delete(entry.key); else openCues.add(entry.key);
      redrawCard(ei);
    } else if (act === 'swap') {
      const info = E.exInfo(entry.ex);
      const slot = E.slotById(entry.slotId);
      const options = [slot.ex, ...(EX[slot.ex].alts || [])].filter((v, i, a) => a.indexOf(v) === i);
      const choice = await modal({
        title: 'Trocar exercício',
        body: `<p class="muted">Fica trocado nos próximos treinos também. Atual: ${esc(info.name)}.</p>
          <div class="choice-list">${options.map((o) => `<button class="choice ${o === entry.ex ? 'on' : ''}" data-pick="${o}">${esc(EX[o].name)}</button>`).join('')}</div>`,
        actions: [{ label: 'Cancelar', value: null }],
        onMount: (wrap, done) => wrap.addEventListener('click', (ev) => {
          const p = ev.target.closest('[data-pick]');
          if (p) done(p.dataset.pick);
        }),
      });
      if (choice && choice !== entry.ex) {
        put('overrides', slot.id, { slotId: slot.id, ex: choice === slot.ex ? null : choice });
        const [fresh] = E.buildEntry(slot, session.deload);
        session.exercises[ei] = fresh;
        save(mode);
        redrawCard(ei);
      }
    } else if (act === 'move-up' || act === 'move-down') {
      // Muda a ordem dos exercícios só neste treino (ex.: chest-to-bar antes das explosive)
      const to = act === 'move-up' ? ei - 1 : ei + 1;
      if (to < 0 || to >= session.exercises.length) return;
      [session.exercises[ei], session.exercises[to]] = [session.exercises[to], session.exercises[ei]];
      save(mode);
      draw();
      document.querySelector(`[data-card="${to}"]`)?.scrollIntoView({ block: 'center' });
      toast(`${E.exInfo(entry.ex, entry).name} passou ${act === 'move-up' ? 'para antes' : 'para depois'} de ${E.exInfo(session.exercises[ei].ex, session.exercises[ei]).name}.`);
    } else if (act === 'remove-ex') {
      const ok = await confirmDialog(`Remover ${E.exInfo(entry.ex, entry).name} deste treino?`, { ok: 'Remover' });
      if (ok) {
        session.exercises.splice(ei, 1);
        save(mode);
        draw();
      }
    } else if (act === 'add-ex' || act === 'add-quick') {
      const choice = act === 'add-quick' ? { ex: btn.dataset.ex } : await pickExercise(session);
      if (!choice) return;
      const fresh = choice.ex ? E.extraEntry(choice.ex, session) : E.customEntry(choice.name, session);
      const at = E.extraPosition(session, fresh.ex);
      session.exercises.splice(at, 0, fresh);
      save(mode);
      draw();
      root.querySelector(`[data-card="${at}"]`)?.scrollIntoView({ block: 'center' });
      toast(`${E.exInfo(fresh.ex, fresh).name} juntado ao treino.`, {
        timeout: 5000,
        action: {
          label: 'Anular',
          fn: () => {
            const i = session.exercises.indexOf(fresh);
            if (i < 0 || getSession(mode) !== session) return;
            if (fresh.sets.some((x) => x.done)) return toast('Já tem séries feitas. Se quiseres tirá-lo, desmarca-as primeiro.');
            session.exercises.splice(i, 1);
            save(mode);
            draw();
          },
        },
      });
    } else if (act === 'discard') {
      const ok = await confirmDialog('Descartar este treino? O que registaste perde-se.', { ok: 'Descartar', danger: true });
      if (ok) {
        local.active = null;
        persistLocal();
        stopRest();
        releaseWakeLock();
        navigate('#/hoje');
        applyPendingUpdate();
      }
    } else if (act === 'finish') {
      finish(session, mode);
    }
  });
}

// ---------- Escolher um exercício para juntar ----------
const GROUPS = { peito: 'Peito', costas: 'Costas', ombros: 'Ombros', 'tríceps': 'Tríceps', 'bíceps': 'Bíceps', abdominais: 'Abdominais', skill: 'Muscle-up', pegada: 'Pegada', pernas: 'Pernas' };
const plain = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// "24/12: 22 kg × 8, 8", "20/12: 12, 12 reps", "24/12: 60 s"
function lastText({ date, entry }) {
  const ws = E.workSets(entry);
  const kind = E.exInfo(entry.ex, entry).kind;
  const same = ws.every((x) => (x.w || 0) === (ws[0].w || 0));
  const reps = ws.map((x) => (same || !x.w ? fmtNum(x.reps) : `${fmtNum(x.w)}×${fmtNum(x.reps)}`)).join(', ');
  return `${fmtDate(date)}: ${same && ws[0].w ? `${fmtNum(ws[0].w)} kg × ` : ''}${reps}${kind === 'hold' ? ' s' : same && ws[0].w ? '' : ' reps'}`;
}

function ideaRow(i, { full = false, place } = {}) {
  const tags = [i.inside ? 'já está no treino' : '', i.paused ? 'em pausa' : '', i.sore.length ? `carrega o ${i.sore.join(' e o ')}` : '', place && !i.here ? `só no ${PLACES[place === 'supera' ? 'estadio' : 'supera'].short}` : ''].filter(Boolean);
  return `<button type="button" class="idea ${full ? 'full' : ''}" data-ex="${i.ex}">
    <span class="idea-text"><strong>${esc(i.name)}</strong>${full ? `<span class="idea-why">${esc(i.why)}</span>` : ''}${tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}
      <span class="idea-last">${i.last ? `Última vez, ${esc(lastText(i.last))}` : full ? 'Ainda não o fizeste na app' : ''}</span></span>
    <span class="idea-target num">${esc(i.target)}</span>${icons.plus}
  </button>`;
}

// Janela com os sugeridos para o sítio do treino, todos os outros por músculo e a pesquisa (em português ou inglês).
// Devolve { ex }, { name } (escrito à mão) ou null
function pickExercise(session) {
  const { place, top, all, sore } = E.exerciseIdeas(session);
  const here = PLACES[place].short;
  const other = PLACES[place === 'supera' ? 'estadio' : 'supera'].short;
  const mine = E.customNames();
  const customRow = (name, last) => `<button type="button" class="idea" data-name="${esc(name)}"><span class="idea-text"><strong>${esc(name)}</strong><span class="idea-last">${last}</span></span>${icons.plus}</button>`;
  // Dentro de cada músculo, primeiro os que já fizeste, do mais recente para o mais antigo
  const byGroup = (items) => Object.entries(GROUPS).map(([g, label]) => {
    const of = items.filter((i) => i.group === g).sort((a, b) => (b.last ? b.last.date : '').localeCompare(a.last ? a.last.date : ''));
    return of.length ? `<h4>${label}</h4>${of.map((i) => ideaRow(i)).join('')}` : '';
  }).join('');
  const lists = `
    <h3>Sugeridos para o ${here}</h3>
    ${top.map((i) => ideaRow(i, { full: true })).join('') || '<p class="muted small">Este treino já tem de tudo. Escolhe abaixo o que quiseres juntar.</p>'}
    ${sore.length ? `<p class="muted small">Marcaste dor no ${esc(sore.join(' e no '))} há pouco: os exercícios que mais carregam essa zona não aparecem aqui em cima.</p>` : ''}
    <h3>Tudo o que dá no ${here}</h3>
    ${mine.length ? `<h4>Os teus</h4>${mine.map((m) => customRow(m.name, `Última vez, ${esc(lastText({ date: m.date, entry: { ex: 'custom', name: m.name, sets: m.sets } }))}`)).join('')}` : ''}
    ${byGroup(all.filter((i) => i.here && !i.inside && !top.includes(i)))}
    <details class="idea-other"><summary>Só no ${other}</summary>${byGroup(all.filter((i) => !i.here && !i.inside))}</details>
    <p class="muted small">Não está aqui? Escreve o nome na pesquisa e junta-o na mesma.</p>`;
  return modal({
    title: 'Adicionar exercício',
    cls: 'pick',
    autofocus: false,
    body: `<div class="pick-search"><input class="input" type="search" data-search placeholder="Procurar: dips, flexões, remada…" aria-label="Procurar exercício" autocomplete="off" enterkeyhint="search" maxlength="60"></div><div data-list>${lists}</div>`,
    actions: [{ label: 'Cancelar', value: null }],
    onMount: (wrap, done) => {
      const list = wrap.querySelector('[data-list]');
      const box = wrap.querySelector('[data-search]');
      box.addEventListener('input', () => {
        const q = box.value.trim();
        const words = plain(q).split(/[\s-]+/).filter(Boolean);
        if (!words.length) { list.innerHTML = lists; return; }
        const hits = all.map((i) => {
          const name = plain(i.name).replace(/-/g, ' ');
          const text = ` ${name} ${plain(i.pt)} ${plain(GROUPS[i.group])} ${name.replace(/ /g, '')}`;
          // Uma ou duas letras só contam no início de uma palavra ("l sit" não é "Inverted sit-ups")
          if (!words.every((w) => text.includes(w.length < 3 ? ` ${w}` : w))) return null;
          const q2 = words.join(' ');
          const level = name === q2 ? 0 : name.startsWith(q2) ? 1 : words.every((w) => ` ${name}`.includes(` ${w}`)) ? 2 : words.every((w) => name.includes(w)) ? 3 : 4;
          return { i, rank: (level ? level * 2 + (i.here ? 0 : 5) : 0) + (i.last ? 0 : 1) };
        }).filter(Boolean).sort((x, y) => x.rank - y.rank).map((x) => x.i);
        const known = hits.some((i) => plain(i.name) === plain(q));
        list.innerHTML = `${hits.map((i) => ideaRow(i, { place })).join('') || '<p class="muted">Não encontrei nenhum com esse nome.</p>'}
          ${known ? '' : customRow(q.replace(/^./, (c) => c.toUpperCase()), 'Juntar com este nome, com peso e reps')}`;
        wrap.querySelector('.modal-body').scrollTop = 0;
      });
      box.addEventListener('keydown', (e) => { if (e.key === 'Enter') box.blur(); });
      list.addEventListener('click', (e) => {
        const b = e.target.closest('.idea');
        if (b) done(b.dataset.ex ? { ex: b.dataset.ex } : { name: b.dataset.name });
      });
    },
  });
}

// Guarda só as séries feitas; o que ficou por fazer vai para "skipped" (fica no histórico,
// mas não conta para pesos, recordes nem marcos).
function cleanSession(session) {
  const c = structuredClone(session);
  const skippedEx = [];
  c.exercises = c.exercises
    .map((e) => {
      const left = e.sets.filter((s) => !s.done && s.kind !== 'warm').length;
      return { ...e, sets: e.sets.filter((s) => s.done).map(({ auto, ...rest }) => rest), ...(left ? { skippedSets: left } : {}) };
    })
    .filter((e) => {
      if (e.sets.length) return true;
      if (e.added) return false; // juntado à mão e não feito: não fazia parte do plano, por isso não fica "por fazer"
      skippedEx.push({ ex: e.ex, slotId: e.slotId || null, name: e.name, target: e.target, prescribed: e.prescribed || null, ...(e.wrist ? { wrist: e.wrist } : {}) });
      return false;
    });
  if (skippedEx.length) c.skippedExercises = [...(c.skippedExercises || []), ...skippedEx];
  E.annotateSession(c);
  return c;
}

// Perguntas rápidas no fim do treino (todas opcionais)
function feedbackForm(session) {
  const place = DAYS[session.day] && DAYS[session.day].place;
  const f = session.feedback || {};
  const isOn = (name, v) => (Array.isArray(f[name]) ? f[name].map(String).includes(String(v)) : f[name] !== null && f[name] !== undefined && String(f[name]) === String(v));
  const chips = (name, opts, multi) => `<div class="chips" data-group="${name}" data-multi="${multi ? 1 : 0}">${opts.map((o) => `<button type="button" class="chip ${isOn(name, o.value) ? 'on' : ''}" data-v="${o.value}">${esc(o.label)}</button>`).join('')}</div>`;
  return `<div class="fb">
    <div class="field"><span>Esforço do treino (1 = muito fácil, 10 = máximo)</span>${chips('srpe', [4, 5, 6, 7, 8, 9, 10].map((n) => ({ value: n, label: String(n) })))}</div>
    <div class="field"><span>Energia hoje</span>${chips('energy', [{ value: 1, label: 'Muito baixa' }, { value: 2, label: 'Baixa' }, { value: 3, label: 'Normal' }, { value: 4, label: 'Boa' }, { value: 5, label: 'Ótima' }])}</div>
    <div class="field"><span>Dor ou desconforto</span>${chips('pain', [{ value: 'nenhuma', label: 'Nenhuma' }, ...PAIN_SPOTS], true)}</div>
    ${place === 'estadio' ? `<div class="field"><span>Condições no parque</span>${chips('cond', CONDITIONS, true)}</div>` : ''}
    <label class="field"><span>Notas</span><textarea class="input" data-notes rows="2" maxlength="500" placeholder="Ex.: pulso esquerdo a incomodar no bench press">${esc(session.notes || '')}</textarea></label>
  </div>`;
}

function bindFeedback(wrap, out) {
  wrap.addEventListener('click', (e) => {
    const b = e.target.closest('[data-group] .chip');
    if (!b) return;
    const g = b.parentElement;
    const name = g.dataset.group;
    const multi = g.dataset.multi === '1';
    const v = isNaN(Number(b.dataset.v)) ? b.dataset.v : Number(b.dataset.v);
    if (multi) {
      if (v === 'nenhuma') g.querySelectorAll('.chip').forEach((x) => x !== b && x.classList.remove('on'));
      else g.querySelector('[data-v="nenhuma"]')?.classList.remove('on');
      b.classList.toggle('on');
      out[name] = [...g.querySelectorAll('.chip.on')].map((x) => x.dataset.v);
    } else {
      const on = !b.classList.contains('on');
      g.querySelectorAll('.chip').forEach((x) => x.classList.remove('on'));
      if (on) b.classList.add('on');
      out[name] = on ? v : null;
    }
  });
  const ta = wrap.querySelector('[data-notes]');
  if (ta) ta.addEventListener('input', () => { out.notes = ta.value; });
}

async function finish(session, mode) {
  const clean = cleanSession(session);
  const nSets = clean.exercises.reduce((a, e) => a + e.sets.filter((s) => s.kind !== 'warm').length, 0);
  if (mode === 'edit') {
    const prev = get('sessions', clean.id);
    if (prev) put('revisions', `${clean.id}@${now()}`, { coll: 'sessions', key: clean.id, at: now(), data: prev });
    put('sessions', clean.id, { ...clean, finishedAt: editing.finishedAt || now(), edits: ((prev && prev.edits) || 0) + 1, editedAt: now() });
    editing = null;
    toast('Alterações guardadas');
    navigate(`#/sessao/${clean.id}`);
    return;
  }
  if (!nSets) {
    const ok = await confirmDialog('Ainda não marcaste nenhuma série como feita. Queres descartar o treino?', { ok: 'Descartar', danger: true });
    if (ok) {
      local.active = null;
      persistLocal();
      stopRest();
      releaseWakeLock();
      navigate('#/hoje');
    }
    return;
  }
  const pending = session.exercises.reduce((a, e) => a + e.sets.filter((s) => !s.done && s.kind !== 'warm').length, 0);
  const fb = {};
  const ok = await modal({
    title: 'Terminar treino',
    body: `<p>${nSets} séries feitas em ${fmtDuration(Date.now() - session.startedAt)}.${pending ? ` Há ${pending} séries por marcar; ficam no histórico como não feitas.` : ''}</p>${feedbackForm(session)}`,
    actions: [{ label: 'Voltar', value: false }, { label: 'Guardar treino', value: true, kind: 'primary' }],
    onMount: (wrap) => bindFeedback(wrap, fb),
    autofocus: false,
  });
  if (!ok) return;
  clean.finishedAt = now();
  clean.duration = clean.finishedAt - clean.startedAt;
  if (fb.notes !== undefined) clean.notes = fb.notes.trim();
  const { notes, ...rest } = fb;
  clean.feedback = { srpe: null, energy: null, pain: [], cond: [], ...rest, at: now() };
  if (clean.feedback.srpe) clean.load = Math.round(clean.feedback.srpe * (clean.duration / 60000));
  put('sessions', clean.id, clean);
  await whenSaved(); // só deixa de haver treino em curso depois de o treino acabado estar guardado
  local.active = null;
  persistLocal();
  stopRest();
  releaseWakeLock();
  resetChosenDay();
  syncNow();
  navigate(`#/sessao/${clean.id}/novo`);
  setTimeout(applyPendingUpdate, 1500);
}

// ---------- Detalhe da sessão ----------
export function setLine(exId, s, entry) {
  const info = E.exInfo(exId, entry);
  let w = '';
  if (info.kind === 'weighted_bw') w = s.w ? `+${fmtNum(s.w)} kg × ` : '';
  else if (info.kind === 'band') w = `banda ${s.band || ''} × `;
  else if (info.kind === 'bodyweight' && s.band) w = `banda ${s.band} × `;
  else if (info.kind !== 'bodyweight' && info.kind !== 'hold' && s.w !== null && s.w !== undefined) w = `${fmtNum(s.w)} × `;
  if (info.kind === 'hold') return `${fmtNum(s.reps)} s`;
  return `${w}${fmtNum(s.reps)}${s.rpe ? ` @${fmtNum(s.rpe)}` : ''}`;
}

export function sessionMeta(s) {
  const bits = [];
  const c = s.ctx || {};
  if (c.makeup) bits.push('Treino de reposição');
  else if (c.extra) bits.push('Treino extra');
  const f = s.feedback || {};
  if (f.srpe) bits.push(`Esforço ${f.srpe}/10`);
  if (f.energy) bits.push(`Energia ${f.energy}/5`);
  const pain = (f.pain || []).filter((p) => p !== 'nenhuma');
  if (pain.length) bits.push(`Dor: ${pain.map((p) => (PAIN_SPOTS.find((x) => x.value === p) || { label: p }).label.toLowerCase()).join(', ')}`);
  if ((f.cond || []).length) bits.push(f.cond.map((v) => (CONDITIONS.find((x) => x.value === v) || { label: v }).label).join(', '));
  const skipped = (s.skippedExercises || []).length + s.exercises.reduce((a, e) => a + (e.skippedSets || 0), 0);
  if (skipped) bits.push(`${skipped} ${skipped === 1 ? 'série ou exercício ficou' : 'séries ou exercícios ficaram'} por fazer`);
  return bits.length ? `<p class="sess-meta muted">${bits.map(esc).join('. ')}.</p>` : '';
}

// Vídeos ligados a este treino (ficheiros no repositório privado dos dados)
function videosPanel(s) {
  const vids = list('media').filter((m) => m.kind === 'video' && (m.sessionId === s.id || (!m.sessionId && m.date === s.date)))
    .sort((a, b) => (a.order ?? a.createdAt ?? 0) - (b.order ?? b.createdAt ?? 0));
  if (!vids.length) return '';
  return `<section class="panel videos">
    <h2 class="panel-title">Vídeos</h2>
    ${vids.map((m) => `<div class="video-item">
      <h3>${esc(m.title || (m.ex ? E.exInfo(m.ex).name : 'Vídeo'))}</h3>
      ${m.set ? `<p class="muted small">${esc(m.set)}</p>` : ''}
      ${m.summary ? `<p>${esc(m.summary)}</p>` : ''}
      ${m.findings && m.findings.length ? `<details><summary>Análise</summary><ul>${m.findings.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}
      <div class="video-box"></div>
      ${m.stills && m.stills.length ? `<div class="stills-box"></div><button class="btn ghost small" data-act="show-stills" data-id="${esc(m.id)}">Ver ${m.stills.length === 1 ? 'imagem' : 'imagens'}</button>` : ''}
      <button class="btn secondary small" data-act="play-video" data-id="${esc(m.id)}">Ver vídeo</button>
      ${m.sizeKB ? `<span class="muted small"> ${fmtNum(Math.round(m.sizeKB / 100) / 10)} MB</span>` : ''}
    </div>`).join('')}
  </section>`;
}

export function renderSession(root, { id, fresh }) {
  const s = get('sessions', id);
  if (!s) {
    root.innerHTML = header('Sessão não encontrada', { back: '#/historico' });
    return;
  }
  const tpl = DAYS[s.day];
  const prs = E.sessionPRs(s);
  const nSets = s.exercises.reduce((a, e) => a + e.sets.filter((x) => x.kind !== 'warm').length, 0);
  const benchBest = E.exerciseHistory('bench').find((h) => h.sessionId === s.id);
  root.innerHTML = `
    ${header(fresh ? 'Treino guardado' : E.dayTitle(s.day), { back: '#/historico', sub: fmtDateLong(s.date) })}
    <section class="panel summary">
      <div class="stat"><span class="num big2">${fmtDuration(s.duration || (s.finishedAt - s.startedAt))}</span><span class="muted">duração</span></div>
      <div class="stat"><span class="num big2">${nSets}</span><span class="muted">séries</span></div>
      ${benchBest && benchBest.e1rm ? `<div class="stat"><span class="num big2">${fmt1(benchBest.e1rm)} kg</span><span class="muted">1RM estimado no bench press</span></div>` : ''}
    </section>
    ${prs.length ? `<section class="panel prs"><h2 class="panel-title">Recordes</h2><ul>${prs.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></section>` : fresh ? '<p class="muted">Sem recordes hoje; o que conta é a consistência.</p>' : ''}
    ${s.deload ? '<p class="muted">Semana de deload.</p>' : ''}
    ${sessionMeta(s)}
    <section class="panel">
      ${s.exercises.map((e) => `
        <div class="sess-ex">
          <h3>${esc(E.exInfo(e.ex, e).name)}</h3>
          <p class="sess-sets num">${e.sets.filter((x) => x.kind !== 'warm').map((x) => `<span class="${x.kind === 'top' ? 'top' : ''}">${esc(setLine(e.ex, x, e))}</span>`).join('')}</p>
          ${attemptNote(e)}
        </div>`).join('')}
      ${s.notes ? `<p class="sess-notes">${esc(s.notes)}</p>` : ''}
    </section>
    ${videosPanel(s)}
    <div class="row-actions">
      ${fresh ? '<a class="btn primary" href="#/hoje">Feito</a>' : ''}
      <button class="btn secondary" data-act="edit-feedback">Editar avaliação</button>
      <button class="btn secondary" data-act="edit">${icons.edit} Editar</button>
      <button class="btn ghost danger-text" data-act="delete">${icons.trash} Apagar</button>
    </div>`;

  // Os vídeos e imagens abertos ocupam memória (vários MB cada) até se largar o endereço: larga-se ao sair do ecrã
  const urls = [];
  const urlOf = (blob, type) => {
    const url = URL.createObjectURL(blob.type.startsWith(type.split('/')[0]) ? blob : new Blob([blob], { type }));
    urls.push(url);
    return url;
  };
  root.addEventListener('forja-leave', () => urls.splice(0).forEach((u) => URL.revokeObjectURL(u)));

  root.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    if (b.dataset.act === 'edit-feedback') {
      const cur = get('sessions', s.id);
      const fb = { ...(cur.feedback || {}) };
      const ok = await modal({
        title: 'Editar avaliação',
        body: `<p class="muted">Esforço, energia, dor e notas deste treino.</p>${feedbackForm(cur)}`,
        actions: [{ label: 'Cancelar', value: false }, { label: 'Guardar', value: true, kind: 'primary' }],
        onMount: (wrap) => bindFeedback(wrap, fb),
        autofocus: false,
      });
      if (!ok) return;
      const { notes, ...rest } = fb;
      const next = { ...cur, feedback: { srpe: null, energy: null, pain: [], cond: [], ...rest, at: (cur.feedback && cur.feedback.at) || now(), editedAt: now() } };
      if (notes !== undefined) next.notes = notes.trim();
      const dur = cur.duration || (cur.finishedAt - cur.startedAt);
      next.load = next.feedback.srpe && dur ? Math.round(next.feedback.srpe * (dur / 60000)) : cur.load ?? null;
      put('revisions', `${cur.id}@${now()}`, { coll: 'sessions', key: cur.id, at: now(), data: cur });
      put('sessions', cur.id, next);
      toast('Avaliação guardada');
      rerender();
      return;
    }
    if (b.dataset.act === 'show-stills') {
      const m = get('media', b.dataset.id);
      const box = b.closest('.video-item').querySelector('.stills-box');
      b.disabled = true;
      b.textContent = 'A carregar…';
      try {
        const blobs = await Promise.all(m.stills.map((st) => fetchRepoBlob(st.file, m.updatedAt)));
        box.innerHTML = m.stills.map((st, i) => `<figure><img src="${urlOf(blobs[i], 'image/jpeg')}" alt="${esc(st.caption || '')}">${st.caption ? `<figcaption class="muted small">${esc(st.caption)}</figcaption>` : ''}</figure>`).join('');
        b.remove();
      } catch (err) {
        b.disabled = false;
        b.textContent = 'Ver imagens';
        toast(err.message || 'Não consegui carregar a imagem.');
      }
      return;
    }
    if (b.dataset.act === 'play-video') {
      const m = get('media', b.dataset.id);
      const box = b.closest('.video-item').querySelector('.video-box');
      b.disabled = true;
      b.textContent = 'A carregar…';
      try {
        const blob = await fetchRepoBlob(m.file, m.updatedAt);
        box.innerHTML = `<video controls playsinline preload="metadata" src="${urlOf(blob, 'video/mp4')}"></video>`;
        b.remove();
      } catch (err) {
        b.disabled = false;
        b.textContent = 'Ver vídeo';
        toast(err.message);
      }
      return;
    }
    if (b.dataset.act === 'edit') {
      startEdit(s.id);
      navigate(`#/sessao/${s.id}/editar`);
    } else if (b.dataset.act === 'delete') {
      const ok = await confirmDialog('Apagar este treino? Não dá para desfazer.', { ok: 'Apagar', danger: true });
      if (ok) {
        remove('sessions', s.id);
        toast('Treino apagado');
        navigate('#/historico');
      }
    }
  });
}

export { rerender };
