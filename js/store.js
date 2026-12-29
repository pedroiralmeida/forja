// Estado da app: guardado no dispositivo e, opcionalmente, sincronizado na nuvem: num repositório privado
// do GitHub (recomendado; cada sincronização fica no histórico do git) ou num gist.
//
// Em memória está tudo em `state`. No dispositivo, os dados vivem na IndexedDB (ver db.js) e grava-se só o registo que
// mudou. No localStorage ficam as coisas deste dispositivo (LOCAL_KEY) e uma cópia de segurança dos dados, feita ao sair (KEY).
//
// Regra importante: um registo nunca se altera no sítio. Cria-se outro e grava-se com put(). É isso que faz subir `rev`,
// e tanto as contas guardadas em engine.js como o texto da sincronização dependem dele para saberem que algo mudou.
import { DEFAULT_SETTINGS } from './data.js';
import { now, uid, debounce, todayISO } from './util.js';
import { stored, writeLog, compact, clearAll } from './db.js';

const KEY = 'forja.state.v1';
const LOCAL_KEY = 'forja.local.v1';
const STAMP_KEY = 'forja.mudou'; // carimbo da última alteração aos dados: diz se a cópia de segurança está em dia
const FILE = 'forja-dados.json';
const API = 'https://api.github.com';

// Coleções guardadas. As últimas servem sobretudo o histórico:
// days: notas por dia (treino falhado e motivo, "hoje não dá");
// settingsHistory: cópia das definições em cada dia em que mudaram (o plano semanal incluído);
// revisions: versões anteriores de treinos editados; meta: versões da app e dispositivos usados;
// exerciseNotes: notas sobre como um exercício é feito (ex.: um braço de cada vez, que máquina), copiadas para os treinos.
// reminders: lembretes de técnica para mostrar nos próximos treinos de um exercício, até os esconderes.
// mealPlans: opção escolhida em cada refeição do guia de refeições, por dia.
// media: vídeos dos treinos. O ficheiro fica no repositório privado dos dados (pasta videos/);
// aqui fica só a ficha (data, treino, exercício, série, descrição, análise e caminho do ficheiro).
export const COLLS = ['sessions', 'bodyweight', 'waist', 'shoulders', 'habits', 'runs', 'milestones', 'deloadWeeks', 'overrides', 'purchases', 'stock',
  'days', 'settingsHistory', 'revisions', 'meta', 'exerciseNotes', 'reminders', 'mealPlans', 'media'];

// Outras coleções que apareçam nos dados (por exemplo, criadas por uma versão mais nova da app noutro dispositivo)
// guardam-se e sincronizam-se tal como vieram, em vez de se perderem.
const NOT_COLLS = new Set(['v', 'settings', 'app', 'exportedAt', '_copia', '_info', 'settingsPatch']);
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const collsOf = (s) => Object.keys(s).filter((c) => !NOT_COLLS.has(c) && isObj(s[c]));

function emptyState() {
  return {
    v: 1,
    settings: { ...structuredClone(DEFAULT_SETTINGS), updatedAt: 0 },
    ...Object.fromEntries(COLLS.map((c) => [c, {}])),
  };
}

function fullSettings(st = {}) {
  const e = structuredClone(DEFAULT_SETTINGS);
  return {
    ...e,
    updatedAt: 0,
    ...st,
    rest: { ...e.rest, ...(st.rest || {}) },
    baseline: {
      ...e.baseline,
      ...(st.baseline || {}),
      bench: { ...e.baseline.bench, ...((st.baseline || {}).bench || {}) },
    },
  };
}

function normalize(s) {
  const out = emptyState();
  if (!isObj(s)) return out;
  out.settings = fullSettings(s.settings || {});
  for (const c of collsOf(s)) out[c] = s[c];
  return out;
}

// Dois valores (só com o que cabe em JSON) são iguais?
function same(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a).filter((k) => a[k] !== undefined);
  const kb = Object.keys(b).filter((k) => b[k] !== undefined);
  return ka.length === kb.length && ka.every((k) => same(a[k], b[k]));
}

// O estado sincronizado (dados de treino). É uma "live binding": não guardes cópias dele.
export let state = emptyState();
// rev sobe sempre que algum dado muda; trainRev só quando muda algo que possa mexer nos treinos. O que se regista a toda
// a hora (comida, creatina, sono) não mexe, e assim cada toque não obriga a refazer as contas dos treinos.
export let rev = 0;
export let trainRev = 0;
const NOT_TRAINING = new Set(['habits', 'mealPlans', 'reminders', 'media', 'meta', 'purchases', 'stock', 'revisions']);
function bump(entries) {
  rev++;
  if (!entries || entries.some(([c]) => !NOT_TRAINING.has(c))) trainRev++;
}

// Estado só deste dispositivo: treino em curso e configuração de sincronização.
export let local = {
  deviceId: uid(),
  active: null,
  sync: { provider: 'gist', token: '', gistId: '', repo: '', path: 'forja-dados.json', lastSync: 0, lastError: '', status: 'off' },
};

const listeners = new Set();
export function onChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function emit(kind) {
  for (const fn of listeners) {
    try { fn(kind); } catch (e) { console.error(e); }
  }
}

// ---------- Coisas deste dispositivo ----------
// Pode haver dois separadores abertos a escrever aqui. Antes de gravar, vê-se se o outro mudou alguma coisa: em cada
// campo fica o que ele mudou, a não ser que esse campo também tenha mudado neste. Sem isto, um separador esquecido
// gravava "sem treino em curso" por cima do treino que estavas a fazer no outro.
let seenLocal = '';
function pullLocal(raw) {
  if (!raw || raw === seenLocal) return false;
  const theirs = JSON.parse(raw);
  const base = seenLocal ? JSON.parse(seenLocal) : null;
  let news = false;
  for (const k of Object.keys(theirs)) {
    if (base && !same(local[k], base[k])) continue;
    if (!same(local[k], theirs[k])) {
      local[k] = k === 'sync' ? { ...local.sync, ...theirs.sync, status: local.sync.status } : theirs[k];
      if (k === 'active' || k === 'timer') news = true;
    }
  }
  seenLocal = raw;
  return news;
}

export function persistLocal() {
  let news = false;
  try {
    news = pullLocal(localStorage.getItem(LOCAL_KEY));
  } catch (e) {
    console.error(e); // o que lá está não se lê: grava-se por cima
  }
  try {
    const text = JSON.stringify(local);
    try {
      localStorage.setItem(LOCAL_KEY, text);
    } catch (e) {
      // Sem espaço: a cópia de segurança pode sair (os dados estão na IndexedDB), o treino em curso é que não se pode perder
      if (mode !== 'db') throw e;
      localStorage.removeItem(KEY);
      localStorage.setItem(LOCAL_KEY, text);
    }
    seenLocal = text;
    if (news) queueMicrotask(() => emit('local'));
  } catch (e) {
    failed(e);
  }
}

// ---------- Abrir ----------
let mode = 'db'; // db: IndexedDB; wait: à espera dela; copy: não há, grava tudo no localStorage como até à 1.49
const LATE = 2500; // se a base de dados demorar mais do que isto (ms), abre com a cópia de segurança, se ela estiver em dia
const STUCK = 20000; // e ao fim disto abre com a que houver
export let lostData = false; // este dispositivo já teve dados, mas agora não se conseguem ler

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

// waiting(preso): chamada se for preciso esperar pelos dados, para a app mostrar isso em vez de abrir com dados velhos.
// Era perigoso: um toque num dia desatualizado gravava-o por cima do dia completo.
// Devolve true se só conseguiu abrir com uma cópia que não está em dia.
export async function load(waiting = () => {}) {
  let raw = null;
  let last = null;
  try {
    raw = localStorage.getItem(KEY);
    last = localStorage.getItem(STAMP_KEY);
    pullLocal(localStorage.getItem(LOCAL_KEY));
  } catch (e) {
    console.error(e);
  }
  local.sync.status = local.sync.token ? (local.sync.lastError ? 'error' : 'ok') : 'off';
  const hadData = !!(raw || last);
  // Sem carimbo, o que lá está foi gravado por uma versão antiga da app e está completo
  const current = !!raw && (!last || raw.startsWith(COPY + last) || raw.startsWith(ONLY + last));

  let disk = await Promise.race([stored, pause(LATE)]); // undefined: ainda não respondeu; null: não há ou está avariada
  if (disk === undefined && hadData && !current) {
    waiting(false);
    disk = await Promise.race([stored, pause(STUCK)]);
    if (disk === undefined) {
      waiting(true);
      if (!raw) disk = await stored; // não há mais nada com que abrir
    }
  }
  if (disk) {
    state = normalize(disk.cols);
    for (const [c, k, r] of disk.log) absorb(c === 'settings' ? { settings: r } : { [c]: { [k]: r } }, { save: false });
    logged = disk.log.length;
  }
  let opened = !!disk && !disk.empty;
  // O que está no localStorage só interessa se a base de dados não abriu, se está vazia (primeira vez depois da 1.49) ou se
  // pode ter alguma coisa que ela não tem: foi gravado por um separador antigo ou quando ela falhou
  if (raw && !(disk && !disk.empty && raw.startsWith(COPY))) {
    try {
      const old = JSON.parse(raw);
      if (disk && !disk.empty) absorb(old);
      else state = normalize(old);
      opened = true;
      if (disk) needCompact = true;
    } catch (e) {
      console.error('Falha a ler dados', e);
    }
  }
  if (disk === undefined) {
    mode = 'wait';
    stored.then((d) => (d ? joinLate(d) : (mode = 'copy')));
  } else if (!disk) mode = 'copy';
  bump();
  seen = last || '';
  partial = !disk && hadData && !current;
  lostData = hadData && !opened;
  if (current && raw.startsWith(COPY)) copied = rev;
  // Pede ao browser para não apagar os dados quando falta espaço (só se ainda não deixou; o Firefox pergunta-te a ti)
  navigator.storage?.persisted?.().then((ok) => ok || navigator.storage.persist()).catch(() => {});
  return partial && !!raw;
}

// A base de dados chegou depois de a app ter aberto com a cópia: junta tudo e passa a gravar lá
function joinLate(d) {
  absorb(d.cols, { save: false });
  for (const [c, k, r] of d.log) absorb(c === 'settings' ? { settings: r } : { [c]: { [k]: r } }, { save: false });
  mode = 'db';
  partial = false;
  needCompact = true;
  tidy().catch(failed);
  emit('ready');
}

// ---------- Gravar no dispositivo ----------
let queue = new Map(); // o que falta gravar: 'coleção/chave' → [coleção, chave, registo]
let needCompact = false;
let logged = 0; // entradas escritas no diário desde o último resumo
let writes = 0; // gravações a decorrer
let saveError = null;
let failedAt = 0;

// Junta as alterações do mesmo toque numa só gravação, feita logo a seguir ao código que as causou
let writing = Promise.resolve();
function save(entries) {
  bump(entries);
  if (!queue.size) writing = Promise.resolve().then(flush);
  for (const e of entries) queue.set(`${e[0]}/${e[1]}`, e);
}
// Acaba quando o que já foi alterado estiver guardado
export function whenSaved() {
  return writing;
}

function failed(e) {
  saveError = e;
  console.error(e);
  if (Date.now() - failedAt < 60000) return; // avisa, mas não a cada toque
  failedAt = Date.now();
  emit('save-error');
}

async function flush() {
  const entries = [...queue.values()];
  queue = new Map();
  if (!entries.length) return;
  seen = uid();
  try {
    localStorage.setItem(STAMP_KEY, seen);
  } catch (e) {
    dropCopy(); // sem o carimbo novo, a cópia antiga continuava a parecer em dia
  }
  writes++;
  try {
    if (mode !== 'db') { saveCopy(ONLY); return; }
    // Muitos registos de uma vez (primeira sincronização, backup importado): compensa refazer o resumo
    if (entries.length > 150) {
      await tidying?.catch(() => {});
      await tidy(true);
    } else {
      await writeLog(entries);
      logged += entries.length;
    }
    saveError = null;
    channel?.postMessage({ stamp: seen, entries });
  } catch (e) {
    // A base de dados falhou: guarda pelo menos a cópia completa e volta a tentar na próxima alteração
    console.error(e);
    needCompact = true;
    saveCopy(ONLY);
  } finally {
    writes--;
  }
}

// Refaz o resumo quando a app vai para segundo plano (não atrasa nada do que estás a fazer)
let tidying = null;
export function tidy(force = false) {
  if (mode !== 'db' || !(force || needCompact || logged >= 25)) return Promise.resolve(false);
  if (tidying) return tidying;
  tidying = (async () => {
    let news = false;
    await compact(() => {
      const { v, ...cols } = state;
      return cols;
    }, (inc) => { if (absorb(inc, { save: false }).changed.length) news = true; }, force || needCompact);
    needCompact = false;
    logged = 0;
    if (news) emit('remote');
    return true;
  })().finally(() => { tidying = null; });
  return tidying;
}

// Cópia dos dados no localStorage, com o carimbo da última alteração que inclui. Há duas:
//   COPY: a cópia de segurança, feita ao sair da app. A IndexedDB tem tudo o que ela tem. Serve se a base de dados demorar ou
//         não abrir, e se for preciso voltar a uma versão antiga da app. Quando os dados crescerem deixa de se fazer: o
//         browser lê o localStorage todo de cada vez que a app abre, e uma cópia grande atrasava sempre a abertura.
//   ONLY: feita quando a base de dados falha. Pode ter coisas que ela não tem, por isso juntam-se ao abrir.
const COPY = '{"_copia":"';
const ONLY = '{"_unica":"';
const COPY_MAX = 1e6; // caracteres
let seen = ''; // carimbo da última alteração que está em memória
// Pode faltar em memória alguma coisa que só a base de dados tem: até ela se ler, as cópias não se dão como completas
let partial = false;
let copied = -1; // valor de rev na última cópia
function dropCopy() {
  try { localStorage.removeItem(KEY); } catch (e) { console.error(e); }
}
function saveCopy(mark) {
  try {
    const text = `${mark}${partial ? 'incompleta' : seen}",${JSON.stringify(state).slice(1)}`;
    if (mark === COPY && text.length > COPY_MAX) dropCopy();
    else localStorage.setItem(KEY, text);
    copied = rev;
    if (mark === ONLY) saveError = null;
  } catch (e) {
    if (mark === ONLY) failed(e);
    else dropCopy(); // uma cópia velha só serve para enganar
  }
}

// Ao sair da app: arruma o diário e, se algo mudou, refaz a cópia de segurança. Enquanto não houver a certeza de que a base
// de dados tem tudo, a cópia vai marcada como única, para ao abrir se juntar o que ela tiver a mais.
export async function onLeave() {
  if (mode !== 'db' || !state.settings.onboarded) return;
  const sure = !needCompact && !writes;
  if (!sure || copied !== rev) saveCopy(sure ? COPY : ONLY);
  try {
    await whenSaved();
    await tidy();
    if (!sure && !needCompact) saveCopy(COPY);
  } catch (e) {
    console.error(e);
  }
}

export function getSaveError() {
  return saveError;
}

// ---------- Vários separadores abertos ----------
// O que um grava, os outros juntam logo, para nenhum trabalhar com dados velhos
const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('forja') : null;
if (channel) {
  channel.onmessage = ({ data }) => {
    if (data === 'reset') { // apagaram tudo noutro separador
      state = emptyState(); // senão, ao sair, este ainda fazia uma cópia do que tinha
      location.reload();
      return;
    }
    const inc = {};
    seen = data.stamp;
    for (const [c, k, r] of data.entries) {
      if (c === 'settings') inc.settings = r;
      else (inc[c] = inc[c] || {})[k] = r;
    }
    if (absorb(inc, { save: false }).changed.length) emit('remote');
  };
}
window.addEventListener('storage', (e) => {
  if (e.key !== LOCAL_KEY) return;
  try { if (pullLocal(e.newValue)) emit('local'); } catch (err) { console.error(err); }
});

// ---------- Registos ----------
// Cada registo guarda quando foi criado (createdAt) e alterado (updatedAt). Ao juntar dados de dois sítios ganha o
// updatedAt maior, por isso cada alteração fica sempre com um maior do que o da versão que substitui, mesmo com relógios
// desacertados: se o do PC estiver 2 minutos adiantado, o que mudares a seguir no telemóvel não volta atrás.
const later = (prev) => Math.max(now(), ((prev && prev.updatedAt) || 0) + 1);

// auto: alteração feita pela app sozinha (por exemplo, copiar uma nota para um treino antigo) ou o peso do ecrã inicial.
// Sobe o updatedAt o mínimo, para perder para qualquer registo ou correção a sério feita noutro sítio
export function put(coll, key, rec, { auto = false } = {}) {
  const prev = state[coll][key];
  const t = auto ? ((prev && prev.updatedAt) || 0) + 1 : later(prev);
  const createdAt = (prev && !prev.deleted && prev.createdAt) || rec.createdAt || now();
  const next = { ...rec, createdAt, updatedAt: t };
  state[coll][key] = next;
  save([[coll, key, next]]);
  scheduleSync();
  return next;
}

// Apagar deixa uma marca (para a sincronização não o ressuscitar) com o conteúdo antigo em "was",
// para o histórico não se perder.
export function remove(coll, key) {
  const prev = state[coll][key];
  const was = prev && !prev.deleted ? prev : prev && prev.was ? prev.was : undefined;
  const next = { deleted: true, deletedAt: now(), updatedAt: later(prev), ...(was ? { was } : {}) };
  state[coll][key] = next;
  save([[coll, key, next]]);
  scheduleSync();
}

export function get(coll, key) {
  const r = state[coll][key];
  return r && !r.deleted ? r : null;
}

export function list(coll) {
  return Object.values(state[coll]).filter((r) => r && !r.deleted);
}

export function settings() {
  return state.settings;
}

// initial: as do ecrã inicial. São um ponto de partida: se aparecerem outras (de outro dispositivo, do GitHub ou da base de
// dados que não tinha aberto), ganham as outras
export function setSettings(patch, { initial = false } = {}) {
  state.settings = { ...state.settings, ...patch, updatedAt: initial ? 1 : later(state.settings) };
  save([['settings', '', state.settings]]);
  scheduleSync();
  snapshotSettings();
}

// Guarda uma cópia das definições (com o plano semanal) no dia em que mudam.
// Assim a app sabe que plano estava em vigor em cada dia do passado.
export function snapshotSettings() {
  if (!state.settings.onboarded) return false;
  const { updatedAt, ...cur } = state.settings;
  const snaps = Object.values(state.settingsHistory).filter((r) => r && !r.deleted).sort((a, b) => a.date.localeCompare(b.date));
  const last = snaps[snaps.length - 1];
  if (last && same(last.settings, cur)) return false;
  const day = todayISO();
  put('settingsHistory', day, { date: day, settings: structuredClone(cur) });
  return true;
}

// Regista a versão da app e o tipo de dispositivo na primeira vez que aparecem
export function noteVersion(version) {
  const key = 'v' + version;
  if (!state.meta[key]) put('meta', key, { kind: 'version', version, firstSeen: now(), deviceId: local.deviceId });
  const dkey = 'device-' + local.deviceId;
  if (!state.meta[dkey]) {
    const mobile = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    put('meta', dkey, { kind: 'device', deviceId: local.deviceId, firstSeen: now(), mobile, ua: navigator.userAgent.slice(0, 160) });
  }
}

// Tamanho aproximado dos dados guardados (bytes)
export function dataSize() {
  try { return new Blob([JSON.stringify(state)]).size; } catch (e) { return JSON.stringify(state).length; }
}

// Junta os registos que vêm de outro sítio: outro dispositivo, um backup, a caixa de entrada ou outro separador.
// Registo a registo, ganha o que foi alterado mais recentemente. As definições são um registo só. Em caso de empate fica o
// de cá, menos quando se junta o ficheiro do GitHub (ties): aí fica o de lá. Assim todos os dispositivos acabam com o mesmo
// (se cada um insistisse no seu, ficavam a gravar por cima uns dos outros) e uma correção feita à mão no ficheiro conta,
// mesmo que alguém se esqueça de mudar o updatedAt.
// Devolve o que mudou cá (changed) e se cá há alguma coisa que lá não está (ahead).
function absorb(inc, { save: store = true, ties = false } = {}) {
  const changed = [];
  let ahead = false;
  // Positivo: fica o que vem de lá (y). Negativo: fica o de cá (x). Zero: são iguais
  const compare = (y, x) => (y.updatedAt || 0) - (x.updatedAt || 0) || (same(x, y) ? 0 : ties ? 1 : -1);
  if (isObj(inc.settings)) {
    const theirs = fullSettings(inc.settings);
    const d = compare(theirs, state.settings);
    if (d > 0) {
      state.settings = theirs;
      changed.push(['settings', '', theirs]);
    } else if (d < 0) ahead = true;
  } else ahead = true;
  for (const c of collsOf(inc)) {
    const mine = state[c] || (state[c] = {});
    for (const [k, y] of Object.entries(inc[c])) {
      if (!y) continue;
      const d = mine[k] ? compare(y, mine[k]) : 1;
      if (d > 0) {
        mine[k] = y;
        changed.push([c, k, y]);
      } else if (d < 0) ahead = true;
    }
  }
  if (!ahead) ahead = collsOf(state).some((c) => Object.keys(state[c]).some((k) => state[c][k] && !(inc[c] && inc[c][k])));
  if (changed.length) {
    if (store) save(changed);
    else bump(changed);
  }
  return { changed, ahead };
}

// ---------- Backup ----------
export function exportJSON() {
  return JSON.stringify({ app: 'forja', exportedAt: new Date().toISOString(), ...state }, null, 1);
}

export function importJSON(obj) {
  if (!obj || typeof obj !== 'object' || !obj.settings) throw new Error('O ficheiro não parece um backup da app.');
  absorb(obj);
  scheduleSync();
  emit('import');
}

export async function resetAll() {
  state = emptyState();
  bump();
  known = '';
  queue = new Map();
  local.active = null;
  delete local.inboxTag;
  persistLocal();
  localStorage.removeItem(KEY);
  localStorage.removeItem(STAMP_KEY);
  lostData = false;
  if (mode !== 'copy') await clearAll().catch((e) => console.error(e));
  if ('caches' in window) caches.delete(FILES_CACHE).catch(() => {});
  channel?.postMessage('reset');
}

// ---------- Dados enviados pelo Claude ----------
// O Claude pode escrever registos em claude/inbox.json no repositório (por exemplo compras e stock).
// A app junta-os ao estado com a mesma regra da sincronização: ganha a versão mais recente de cada registo,
// por isso o que alterares ou apagares na app não volta atrás.
let inboxAt = 0;
export async function loadInbox({ force = false } = {}) {
  if (!state.settings.onboarded) return false; // dispositivo ainda por configurar: os dados vêm do GitHub ou do ecrã inicial
  if (!force && Date.now() - inboxAt < 10 * 60 * 1000) return false;
  inboxAt = Date.now();
  try {
    // no-cache: pergunta ao servidor se o ficheiro mudou. Quase nunca mudou, e nesse caso não se descarrega nada
    const res = await fetch('./claude/inbox.json', { cache: 'no-cache' });
    if (!res.ok) return false;
    const tag = res.headers.get('etag') || res.headers.get('last-modified') || '';
    if (tag && tag === local.inboxTag) return false; // esta versão já foi junta
    const inbox = await res.json();
    const incoming = {};
    for (const c of COLLS) if (isObj(inbox[c])) incoming[c] = inbox[c];
    let news = absorb(incoming).changed.length > 0;
    const sp = inbox.settingsPatch;
    if (isObj(sp) && (sp.updatedAt || 0) > (state.settings.updatedAt || 0)) {
      state.settings = { ...state.settings, ...sp };
      save([['settings', '', state.settings]]);
      news = true;
    }
    local.inboxTag = tag;
    persistLocal();
    if (!news) return false;
    snapshotSettings();
    emit('remote');
    scheduleSync();
    return true;
  } catch (e) {
    return false;
  }
}

// ---------- Sincronização com o GitHub ----------
function setStatus(status) {
  local.sync.status = status;
  emit('sync-status');
}

// Limite de tempo de um pedido: 45 s mais o que demoram os dados com rede muito fraca (10 KB por segundo). Sem limite, um
// pedido pendurado deixava a app "A sincronizar" para sempre; com um limite fixo, um ficheiro grande nunca chegava ao fim
const timeLimit = (bytes) => 45000 + bytes / 10;

// retry no erro: é passageiro (rede, servidor ocupado) e vale a pena tentar outra vez sozinho
const netError = (e) => Object.assign(new Error(e && e.name === 'TimeoutError' ? 'O GitHub demorou demasiado a responder.' : 'Sem ligação ao GitHub.'), { retry: true });

async function ghFetch(path, { method = 'GET', body, accept = 'application/vnd.github+json', etag = '' } = {}) {
  const headers = { Accept: accept, Authorization: 'Bearer ' + local.sync.token.trim(), 'X-GitHub-Api-Version': '2022-11-28' };
  if (body) headers['Content-Type'] = 'application/json';
  if (etag) headers['If-None-Match'] = etag;
  try {
    const text = body ? JSON.stringify(body) : undefined;
    const signal = AbortSignal.timeout?.(timeLimit(text ? text.length : local.sync.size || 0));
    return await fetch(API + path, { method, headers, body: text, cache: 'no-store', signal });
  } catch (e) {
    // O browser só deixa mandar o If-None-Match se o GitHub o aceitar (hoje aceita). Se deixar de aceitar, lê-se tudo
    if (etag && e.name === 'TypeError' && navigator.onLine) return ghFetch(path, { method, body, accept });
    throw netError(e);
  }
}

function ghError(res) {
  const s = res.status;
  if (s === 401) return new Error('O token é inválido ou expirou.');
  if (s === 404) {
    return new Error(local.sync.provider === 'repo'
      ? 'Repositório não encontrado, ou o token não tem acesso a ele (confirma o nome e as permissões do token).'
      : 'Gist não encontrado, ou o token não tem permissão para gists.');
  }
  if (s === 409 || s === 422) return Object.assign(new Error('Conflito: outro dispositivo gravou ao mesmo tempo.'), { code: 'conflict', retry: true });
  if (s === 403 || s === 429) return Object.assign(new Error('O GitHub recusou o pedido (permissões do token ou limite de pedidos).'), { retry: s === 429 });
  return Object.assign(new Error('Erro do GitHub: ' + s), { retry: s >= 500 });
}

async function gh(path, opts = {}) {
  const res = await ghFetch(path, opts);
  if (!res.ok) throw ghError(res);
  return res.status === 204 ? null : res.json().catch((e) => { throw netError(e); });
}

// ---------- Repositório privado: o ficheiro forja-dados.json, com histórico no git ----------
// JSON com chaves ordenadas e uma linha por campo: o histórico do git mostra só o que mudou.
// O texto de cada registo fica guardado enquanto ele não muda, por isso refazer o ficheiro inteiro é quase só juntar pedaços.
function sortKeys(v) {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])]));
  return v;
}
const texts = new WeakMap();
function textOf(v, pad) {
  let t = isObj(v) ? texts.get(v) : undefined;
  if (t === undefined) {
    t = JSON.stringify(sortKeys(v), null, 1);
    if (t !== undefined) t = t.replace(/\n/g, '\n' + pad);
    if (isObj(v)) texts.set(v, t);
  }
  return t;
}
export function fileText() {
  const colls = new Set(collsOf(state));
  const parts = [];
  for (const c of Object.keys(state).sort()) {
    let t;
    if (colls.has(c)) {
      const rows = [];
      for (const k of Object.keys(state[c]).sort()) {
        const r = textOf(state[c][k], '  ');
        if (r !== undefined) rows.push(`  ${JSON.stringify(k)}: ${r}`);
      }
      t = rows.length ? `{\n${rows.join(',\n')}\n }` : '{}';
    } else t = textOf(state[c], ' ');
    if (t !== undefined) parts.push(` ${JSON.stringify(c)}: ${t}`);
  }
  return `{\n${parts.join(',\n')}\n}\n`;
}

const utf8 = new TextEncoder();
function b64encode(bytes) {
  if (bytes.toBase64) return bytes.toBase64();
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

// A "impressão digital" que o git dá a um ficheiro com este conteúdo. Serve para saber, sem descarregar nada, se o que
// está no GitHub é igual ao que está aqui
async function gitSha(bytes) {
  if (!globalThis.crypto?.subtle) return '';
  const head = utf8.encode(`blob ${bytes.length}\0`);
  const all = new Uint8Array(head.length + bytes.length);
  all.set(head);
  all.set(bytes, head.length);
  const h = new Uint8Array(await crypto.subtle.digest('SHA-1', all));
  return Array.from(h, (x) => x.toString(16).padStart(2, '0')).join('');
}

// Vai buscar um ficheiro do repositório privado dos dados (por exemplo um vídeo) e devolve um Blob. Os últimos ficam
// guardados no dispositivo: ver outra vez o mesmo vídeo não gasta dados e funciona sem internet.
export const FILES_CACHE = 'forja-ficheiros'; // o service worker não apaga esta cache quando a app muda de versão
const FILES_MAX = 12;
export async function fetchRepoBlob(path, version = '') {
  if (local.sync.provider !== 'repo' || !local.sync.repo || !local.sync.token) {
    throw new Error('Liga a sincronização com o repositório (Mais → Sincronizar) para veres os vídeos.');
  }
  const url = `/repos/${local.sync.repo}/contents/${path.split('/').map(encodeURIComponent).join('/')}`;
  const cache = 'caches' in window ? await caches.open(FILES_CACHE).catch(() => null) : null;
  const key = `${API}${url}?v=${version}`; // se a ficha do vídeo mudar, vai buscá-lo outra vez
  const hit = cache && (await cache.match(key));
  if (hit) return hit.blob();
  let res;
  try {
    res = await fetch(API + url, {
      headers: { Accept: 'application/vnd.github.raw', Authorization: 'Bearer ' + local.sync.token.trim(), 'X-GitHub-Api-Version': '2022-11-28' },
    });
  } catch (e) {
    throw new Error('Sem ligação ao GitHub.');
  }
  if (res.status === 404) throw new Error('O vídeo não foi encontrado no repositório.');
  if (!res.ok) throw new Error('Erro do GitHub ao abrir o vídeo: ' + res.status);
  const blob = await res.blob();
  if (cache) {
    cache.put(key, new Response(blob))
      .then(() => cache.keys())
      .then((keys) => Promise.all(keys.slice(0, -FILES_MAX).map((k) => cache.delete(k))))
      .catch(() => {});
  }
  return blob;
}

function repoPath() {
  const { repo, path } = local.sync;
  return `/repos/${repo}/contents/${(path || FILE).split('/').map(encodeURIComponent).join('/')}`;
}

// Lê o ficheiro. have: versão (sha) que já foi junta; se ainda for essa, o GitHub responde "igual" sem o mandar outra vez
async function readRepoFile(have) {
  const res = await ghFetch(repoPath(), { accept: 'application/vnd.github.raw', etag: have ? `"${have}"` : '' });
  if (res.status === 304) return { same: true };
  if (res.status === 404) return { missing: true };
  if (!res.ok) throw ghError(res);
  const bytes = new Uint8Array(await res.arrayBuffer().catch((e) => { throw netError(e); }));
  const sha = (await gitSha(bytes)) || (await gh(repoPath())).sha;
  const text = new TextDecoder().decode(bytes);
  try {
    const data = text.trim() ? JSON.parse(text) : {};
    return { data: isObj(data) ? data : {}, sha };
  } catch (e) {
    throw new Error('O ficheiro de dados no GitHub está estragado (não é JSON válido).');
  }
}

async function writeRepoFile(bytes, sha) {
  const when = new Intl.DateTimeFormat('pt-PT', { dateStyle: 'short', timeStyle: 'short' }).format(new Date());
  const res = await gh(repoPath(), {
    method: 'PUT',
    body: {
      message: `Forja: dados (${when}, dispositivo ${local.deviceId.slice(0, 6)})`,
      content: b64encode(bytes),
      ...(sha ? { sha } : {}),
    },
  });
  return res.content.sha;
}

// Versão (sha) do ficheiro do GitHub que, de certeza, já está toda contida nos dados em memória. Só vale nesta sessão e
// nunca se guarda: é ela que autoriza a enviar sem ler primeiro. Se os dados deste dispositivo se perdessem ou voltassem
// atrás, uma versão guardada faria a app pôr dados velhos por cima dos bons.
let known = '';
let sentRev = -1; // rev dos dados na última sincronização desta sessão: se ainda for o mesmo, não há nada por enviar

// O ficheiro a enviar e a impressão digital dele
async function pack() {
  const at = rev;
  const bytes = utf8.encode(fileText());
  return { at, bytes, sha: await gitSha(bytes) };
}

// Guardado em local.sync: sha, a versão do GitHub na última sincronização, e mine, a impressão digital dos dados daqui
// nesse momento. Ao abrir a app, se os dados ainda derem a mesma impressão digital, basta perguntar se há novidades.
async function syncRepo() {
  const done = (sha, p) => { known = sha; sentRev = p.at; Object.assign(local.sync, { sha, mine: p.sha, size: p.bytes.length }); };
  for (let attempt = 0; ; attempt++) {
    const idle = known && rev === sentRev;
    const mine = idle ? null : await pack();
    const clean = idle || (!!mine.sha && mine.sha === local.sync.mine); // nada por enviar desde a última sincronização
    try {
      if (known && mine?.sha && !clean) {
        // Envio logo, sem descarregar nada. Se outro dispositivo gravou entretanto, o GitHub recusa (a versão já é outra)
        // e só aí se vai buscar o que ele pôs
        done(await writeRepoFile(mine.bytes, known), mine);
        return;
      }
      const r = await readRepoFile(clean ? local.sync.sha : '');
      if (r.same) {
        known = local.sync.sha;
        if (mine) sentRev = mine.at;
        return;
      }
      if (r.missing) {
        const p = mine || (await pack());
        done(await writeRepoFile(p.bytes, ''), p);
        return;
      }
      const { changed, ahead } = absorb(r.data, { ties: true });
      const at = rev;
      if (changed.length) emit('remote');
      snapshotSettings();
      const more = ahead || rev !== at; // há aqui coisas que lá não estão (ou acabaram de mudar)
      const p = await pack();
      done(more ? await writeRepoFile(p.bytes, r.sha) : r.sha, p);
      return;
    } catch (e) {
      if (e.code !== 'conflict' || attempt >= 3) throw e;
      known = '';
      Object.assign(local.sync, { sha: '', mine: '' });
      await pause(400 * (attempt + 1)); // dá tempo ao GitHub para mostrar o que o outro dispositivo gravou
    }
  }
}

async function findGist() {
  for (let page = 1; page <= 5; page++) {
    const listRes = await gh(`/gists?per_page=100&page=${page}`);
    const g = listRes.find((x) => x.files && x.files[FILE]);
    if (g) return g.id;
    if (listRes.length < 100) break;
  }
  return null;
}

async function readGist(id) {
  const g = await gh('/gists/' + id);
  const f = g.files && g.files[FILE];
  if (!f) return null;
  let content = f.content;
  if (f.truncated && f.raw_url) {
    const r = await fetch(f.raw_url, { cache: 'no-store' });
    content = await r.text();
  }
  return JSON.parse(content);
}

const gistFile = () => ({ files: { [FILE]: { content: JSON.stringify(state) } } });

async function syncGist() {
  let id = local.sync.gistId || (await findGist());
  if (!id) {
    const g = await gh('/gists', { method: 'POST', body: { description: 'Forja: dados de treino (sincronização da app)', public: false, ...gistFile() } });
    local.sync.gistId = g.id;
    return;
  }
  local.sync.gistId = id;
  const remote = await readGist(id);
  const { changed, ahead } = isObj(remote) ? absorb(remote, { ties: true }) : { changed: [], ahead: true };
  const at = rev;
  if (changed.length) emit('remote');
  snapshotSettings();
  if (ahead || rev !== at) await gh('/gists/' + id, { method: 'PATCH', body: gistFile() });
}

let syncing = null;
let again = false; // pediram outra sincronização enquanto esta corria: pode haver alterações que ela já não apanhou

export function syncConfigured() {
  return !!local.sync.token;
}

export async function syncNow() {
  if (!local.sync.token) return { ok: false, reason: 'off' };
  if (!navigator.onLine) {
    setStatus('offline');
    return { ok: false, reason: 'sem internet' };
  }
  if (syncing) { again = true; return syncing; }
  debouncedSync.cancel();
  syncing = (async () => {
    setStatus('syncing');
    try {
      await (local.sync.provider === 'repo' ? syncRepo() : syncGist());
      local.sync.lastSync = now();
      local.sync.lastError = '';
      tries = 0;
      setStatus('ok');
      return { ok: true };
    } catch (e) {
      local.sync.lastError = e.message || String(e);
      setStatus('error');
      if (e.retry) retryLater();
      return { ok: false, reason: local.sync.lastError };
    } finally {
      persistLocal();
      syncing = null;
      if (again) {
        again = false;
        if (document.hidden) syncNow(); else scheduleSync();
      }
    }
  })();
  return syncing;
}

// Falhas passageiras (rede fraca no Estádio, por exemplo): volta a tentar sozinha, cada vez com mais espaço
let tries = 0;
let retryTimer = null;
function retryLater() {
  clearTimeout(retryTimer);
  if (tries >= 6) return; // já são mais de 10 minutos: fica para a próxima alteração ou para quando voltares à app
  retryTimer = setTimeout(() => { if (!document.hidden) syncNow(); }, Math.min(300, 20 * 2 ** tries++) * 1000);
}

// Cada envio leva o ficheiro inteiro, por isso espera um bocado para juntar o que fores registando a seguir. Ao sair da app
// (flushSync) e ao terminar um treino envia logo.
const debouncedSync = debounce(() => syncNow(), 45000);

export function scheduleSync() {
  if (local.sync.token) debouncedSync();
}

// Ao sair da app, envia já o que estava à espera: em segundo plano, o Android pode parar o temporizador
export function flushSync() {
  debouncedSync.flush();
}

// provider 'repo': repositório privado (repo = 'dono/nome'); 'gist': gist secreto
export function connectSync(token, { provider = 'gist', repo = '' } = {}) {
  local.sync.token = token.trim();
  local.sync.provider = provider;
  local.sync.repo = repo.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/$/, '');
  local.sync.path = local.sync.path || FILE;
  local.sync.gistId = '';
  local.sync.sha = '';
  local.sync.mine = '';
  local.sync.lastError = '';
  known = '';
  persistLocal();
  return syncNow();
}

export function disconnectSync() {
  local.sync = { provider: 'gist', token: '', gistId: '', repo: '', path: FILE, lastSync: 0, lastError: '', status: 'off' };
  known = '';
  clearTimeout(retryTimer);
  persistLocal();
  emit('sync-status');
}
