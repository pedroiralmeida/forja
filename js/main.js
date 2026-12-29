// Arranque: navegação, tema, service worker e sincronização
import {
  load, local, state, settings, onChange, syncNow, syncConfigured, flushSync, loadInbox, snapshotSettings, noteVersion, put, persistLocal, tidy, onLeave, lostData,
} from './store.js';
import * as E from './engine.js';
import { APP_VERSION } from './data.js';
import { setRouter, icons, toast, buildRest, requestWakeLock, unlockAudio, header, remember, restore } from './ui.js';
import { renderToday, renderOnboarding, resetChosenDay } from './view-today.js';
import { renderWorkout, renderSession } from './view-workout.js';
import { esc, todayISO, isoToMs, addDays } from './util.js';

const view = document.getElementById('view');

// Ecrã para quando é preciso esperar pelos dados (quase nunca acontece)
function opening(title, text = '', buttons = '') {
  view.innerHTML = `<div class="view-inner"><section class="empty"><h1>${title}</h1>${text ? `<p>${text}</p>` : ''}${buttons}</section></div>`;
}
const RELOAD = '<button class="btn primary" onclick="location.reload()">Tentar outra vez</button>';

const oldCopy = await load((stuck) => opening('A abrir os teus dados…', stuck ? 'O telemóvel está a demorar mais do que é normal a lê-los. Se isto não passar, fecha a app e volta a abrir.' : '', stuck ? RELOAD : ''));
// Histórico: versão da app, dispositivo e definições em vigor hoje
try {
  if (settings().onboarded && !oldCopy) { noteVersion(APP_VERSION); snapshotSettings(); }
} catch (e) { console.error(e); }

const TABS = [
  { id: 'today', href: '#/hoje', label: 'Hoje', icon: icons.today },
  { id: 'progress', href: '#/progresso', label: 'Progresso', icon: icons.progress },
  { id: 'body', href: '#/corpo', label: 'Corpo', icon: icons.body },
  { id: 'history', href: '#/historico', label: 'Histórico', icon: icons.history },
  { id: 'more', href: '#/mais', label: 'Mais', icon: icons.more },
];

const nav = document.getElementById('nav');
nav.innerHTML = `
  <a class="brand" href="#/hoje" aria-label="Forja: início"><span class="brand-mark" aria-hidden="true"></span><span class="brand-name">Forja</span></a>
  <div class="tabs">${TABS.map((t) => `<a class="tab" data-tab="${t.id}" href="${t.href}">${t.icon}<span class="tab-label">${t.label}</span></a>`).join('')}</div>
  <div class="nav-sync" data-sync aria-live="polite"></div>`;

// Tema: escolha deste dispositivo (botão no canto ou Definições) ou, sem escolha, o das definições
const SUN = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M4.2 4.2l1.8 1.8M18 18l1.8 1.8M2 12h2.5M19.5 12H22M4.2 19.8 6 18M18 6l1.8-1.8"/></svg>';
const MOON = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11Z"/></svg>';
const isDark = () => {
  const t = local.theme || settings().theme || 'auto';
  return t === 'dark' || (t === 'auto' && !matchMedia('(prefers-color-scheme: light)').matches);
};
const themeFab = document.body.appendChild(Object.assign(document.createElement('button'), { className: 'theme-fab', type: 'button' }));
function applyTheme() {
  const t = local.theme || settings().theme || 'auto';
  document.documentElement.dataset.theme = t;
  // O index.html lê daqui, para a app já abrir com o tema certo
  try { if (localStorage.getItem('forja.theme') !== t) localStorage.setItem('forja.theme', t); } catch (e) { /* sem espaço */ }
  const dark = isDark();
  document.querySelector('meta[name="theme-color"]').setAttribute('content', dark ? '#1C2026' : '#EEF0F2');
  themeFab.innerHTML = dark ? SUN : MOON;
  themeFab.setAttribute('aria-label', dark ? 'Desligar o modo escuro' : 'Ligar o modo escuro');
  themeFab.title = dark ? 'Modo claro' : 'Modo escuro';
}
themeFab.addEventListener('click', () => {
  local.theme = isDark() ? 'light' : 'dark';
  persistLocal();
  applyTheme();
});
applyTheme();
matchMedia('(prefers-color-scheme: light)').addEventListener('change', applyTheme);
window.addEventListener('forja-theme', applyTheme);

function setActiveTab(tab) {
  nav.querySelectorAll('.tab').forEach((a) => {
    const on = a.dataset.tab === tab;
    a.classList.toggle('on', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  const todayTab = nav.querySelector('[data-tab="today"]');
  todayTab.classList.toggle('live', !!local.active);
  todayTab.querySelector('.tab-label').textContent = local.active ? 'Treino' : 'Hoje';
  todayTab.setAttribute('href', local.active ? '#/treino' : '#/hoje');
}

function updateSyncIndicator() {
  const el = nav.querySelector('[data-sync]');
  const s = local.sync;
  if (!s.token) { el.innerHTML = ''; return; }
  const map = { ok: 'Sincronizado', syncing: 'A sincronizar', error: 'Erro de sincronização', offline: 'Sem internet' };
  el.innerHTML = `<a href="#/mais/sync" class="sync-pill s-${s.status}">${icons.sync}<span>${map[s.status] || ''}</span></a>`;
}

// Ecrãs que não fazem falta para abrir a app. O código deles carrega sozinho logo a seguir ao primeiro ecrã.
const LAZY = {
  progress: () => import('./view-progress.js'),
  body: () => import('./view-body.js'),
  more: () => import('./view-more.js'),
  stock: () => import('./view-stock.js'),
};
const views = {};
function fetchView(name) {
  return LAZY[name]().then((m) => { views[name] = m; });
}

let lastPath = null;
let drawnDay = ''; // dia em que o ecrã foi desenhado

// Voltar atrás põe o ecrã anterior no sítio onde estava (por exemplo, a meio do Histórico)
history.scrollRestoration = 'manual';
const entryIndex = () => window.navigation?.currentEntry?.index ?? -1;
const visited = []; // por posição no histórico do browser: { path, y }
let lastIndex = -1;
view.addEventListener('click', (e) => {
  const a = e.target.closest('a.back');
  const prev = visited[lastIndex - 1];
  if (!a || !prev || a.getAttribute('href') !== '#' + prev.path) return;
  e.preventDefault();
  history.back();
});

// Os dados deste dispositivo não se conseguiram ler, ou só há uma cópia a que falta o que registaste por último. Não se abre
// a app assim: um toque gravava o dia incompleto por cima do completo, e o ecrã inicial fazia o mesmo às definições. Vai-se
// primeiro ao GitHub; se também não der, dizes tu o que queres fazer.
let trouble = oldCopy ? 'copia' : !settings().onboarded && (lostData || syncConfigured()) ? 'nada' : '';
let recovering = false;
async function recover() {
  if (recovering) return;
  recovering = true;
  let r = { ok: false };
  if (syncConfigured()) {
    opening('A ir buscar os teus dados ao GitHub…');
    r = await syncNow();
  }
  recovering = false;
  if (r.ok) trouble = ''; // trouxe os dados ou, se também não tem nenhuns, é mesmo a primeira vez
  if (!trouble) { render(); return; }
  const copy = trouble === 'copia';
  const why = !syncConfigured() ? '' : ` Também não consegui ir buscá-los ao GitHub${r.reason ? ` (${esc(r.reason)})` : ''}.`;
  opening(copy ? 'Os dados mais recentes não abriram' : 'Não consegui abrir os teus dados',
    `${copy ? 'Só consegui ler uma cópia, e falta-lhe o que registaste por último.' : 'A base de dados do browser não respondeu.'}${why} Tenta outra vez; costuma chegar.`,
    `${RELOAD}${`<p><a class="link" href="#/mais/sync">${syncConfigured() ? 'Ver a sincronização' : 'Ir buscar os dados ao GitHub'}</a></p>`}<p><button class="link" data-go>${copy ? 'Abrir a cópia assim mesmo' : 'Começar do zero'}</button></p>`);
  view.querySelector('[data-go]').onclick = () => { trouble = ''; render(); };
}

function render() {
  const raw = location.hash.slice(1) || '/hoje';
  const path = raw.split('#')[0];
  const parts = path.split('/').filter(Boolean);
  const S = settings();
  if (trouble && path !== '/mais/sync') { recover(); return; }
  if (!S.onboarded && !['inicio', 'mais'].includes(parts[0])) {
    location.replace('#/inicio');
    return;
  }
  const same = path === lastPath;
  const lazy = { progresso: 'progress', exercicio: 'progress', historico: 'progress', corpo: 'body', mais: parts[1] === 'stock' ? 'stock' : 'more' }[parts[0]];
  if (lazy && !views[lazy]) {
    fetchView(lazy).then(render, (err) => {
      console.error(err);
      if (location.hash.slice(1).split('#')[0] === path) opening('Este ecrã não carregou', 'Vê se tens internet e tenta outra vez.', RELOAD);
    });
    return;
  }
  const scrollY = window.scrollY;
  const old = view.firstElementChild;
  const kept = same && old ? remember(old) : null;
  const index = entryIndex();
  if (!same && visited[lastIndex]) visited[lastIndex].y = scrollY;
  const back = !same && index >= 0 && index < lastIndex && visited[index]?.path === path ? visited[index].y : 0;
  if (index !== lastIndex || !same) {
    visited.length = Math.min(visited.length, index + 1);
    if (index >= 0) visited[index] = { path, y: back };
    lastIndex = index;
  }
  lastPath = path;
  late = false;
  drawnDay = todayISO();
  const root = document.createElement('div');
  root.className = 'view-inner';
  old?.dispatchEvent(new Event('forja-leave'));
  view.replaceChildren(root);
  let tab = 'today';
  const { progress: P, body: B, more: M, stock: K } = views;
  try {
    switch (parts[0]) {
      case 'inicio':
        if (S.onboarded) { location.replace('#/hoje'); return; }
        tab = null; renderOnboarding(root); break;
      case 'hoje': renderToday(root); break;
      case 'treino': renderWorkout(root, { mode: 'active' }); break;
      case 'progresso': tab = 'progress'; P.renderProgress(root); break;
      case 'exercicio': tab = 'progress'; P.renderExercise(root, { id: parts[1] }); break;
      case 'corpo': tab = 'body'; B.renderBody(root); break;
      case 'historico': tab = 'history'; P.renderHistory(root); break;
      case 'sessao':
        tab = 'history';
        if (parts[2] === 'editar') renderWorkout(root, { mode: 'edit', id: parts[1] });
        else renderSession(root, { id: parts[1], fresh: parts[2] === 'novo' });
        break;
      case 'mais':
        tab = 'more';
        if (parts[1] === 'stock') K.renderStock(root);
        else if (parts[1] === 'ferramentas') M.renderTools(root);
        else if (parts[1] === 'guia') M.renderGuide(root, { id: parts[2] });
        else if (parts[1] === 'definicoes') M.renderSettings(root);
        else if (parts[1] === 'sync') M.renderSync(root);
        else if (parts[1] === 'dados') M.renderData(root);
        else M.renderMore(root);
        break;
      default:
        location.replace('#/hoje');
        return;
    }
  } catch (err) {
    console.error(err);
    root.innerHTML = `${header('Algo correu mal')}<section class="panel"><p>Este ecrã falhou a abrir: ${esc(err.message)}</p><a class="btn primary" href="#/hoje">Voltar a Hoje</a></section>`;
  }
  document.body.classList.toggle('no-nav', tab === null);
  setActiveTab(tab);
  updateSyncIndicator();
  restore(root, kept);
  window.scrollTo(0, same ? scrollY : back);
}

setRouter(render);
window.addEventListener('hashchange', render);

function isTyping() {
  const a = document.activeElement;
  return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT');
}
const modalOpen = () => !!document.querySelector('.modal-wrap:not(.out)');

// Com um gráfico em ecrã inteiro, redesenhar o ecrã fechava-o: espera que ele feche
const chartOpen = () => !!document.querySelector('.is-full');
let late = false;
function refresh() {
  if (isTyping()) return;
  if (chartOpen()) late = true; else render();
}
window.addEventListener('forja-full-off', () => { if (late) render(); });

const onToday = () => (location.hash || '#/hoje').startsWith('#/hoje');

let lastSyncErr = local.sync.status === 'error';
onChange((kind) => {
  if (kind === 'ready') { // a base de dados respondeu, depois de a app ter aberto sem ela
    trouble = '';
    applyTheme();
    refresh();
  } else if (kind === 'remote') {
    applyTheme();
    refresh();
  } else if (kind === 'local') {
    // Outro separador começou, mudou ou acabou o treino em curso ou o descanso
    buildRest();
    setActiveTab(nav.querySelector('.tab.on')?.dataset.tab);
    if (onToday() || location.hash.startsWith('#/treino')) render();
  } else if (kind === 'sync-status') {
    updateSyncIndicator();
    // O aviso de erro de sincronização vive no ecrã Hoje: redesenha quando o erro aparece ou desaparece
    const isErr = local.sync.status === 'error';
    if (isErr !== lastSyncErr) {
      lastSyncErr = isErr;
      if (onToday() && !isTyping()) render();
    }
    if (local.sync.status === 'ok') annotateSaved();
  } else if (kind === 'save-error') {
    toast('Não foi possível guardar neste dispositivo (espaço cheio?). Exporta um backup.', { timeout: 8000 });
  }
});

// Desbloqueia o som no primeiro toque (os browsers exigem um gesto)
window.addEventListener('pointerdown', unlockAudio, { once: true });

// Previsão da chuva no Estádio (decide trocas entre Supera e Estádio): no máximo de 3 em 3 horas
function refreshWeather() {
  E.refreshWeather().then((changed) => {
    if (changed && onToday() && !isTyping() && !local.active) render();
  });
}
refreshWeather();

// A app fica aberta de um dia para o outro: à meia-noite, ou ao voltar a ela no dia seguinte, o ecrã passa para o dia novo
let dayTimer = null;
function checkDay() {
  clearTimeout(dayTimer);
  const path = location.hash;
  const old = drawnDay && drawnDay !== todayISO() && !path.startsWith('#/treino') && !path.endsWith('/editar');
  const busy = isTyping() || modalOpen() || chartOpen();
  if (old && !busy) {
    resetChosenDay(); // o dia escolhido na semana era do ecrã de ontem
    render();
  }
  // Se estavas a meio de alguma coisa, tenta outra vez daqui a pouco; senão, só volta a ser preciso à meia-noite
  dayTimer = setTimeout(checkDay, old && busy ? 20000 : Math.max(1000, isoToMs(addDays(todayISO(), 1)) - Date.now() + 500));
}
checkDay();

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    checkDay();
    refreshWeather();
    if (local.active) requestWakeLock();
    buildRest();
    if (syncConfigured() && Date.now() - (local.sync.lastSync || 0) > 30000) syncNow();
    loadInbox();
  } else leaving();
});
// A sair da app: guarda o que estava à espera de um temporizador, porque o Android pode pará-los ou fechar a app
function leaving() {
  if (local.active) persistLocal();
  flushSync();
  onLeave();
}
window.addEventListener('pagehide', leaving);
window.addEventListener('online', () => { if (syncConfigured()) syncNow(); refreshWeather(); });

// Service worker: funciona offline e avisa quando há versão nova
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  const sw = navigator.serviceWorker;
  let reg = null;
  let stale = false; // já há uma versão nova a servir a app e falta recarregar esta página
  let first = !sw.controller; // primeira instalação: não há versão antiga para trocar, não recarrega

  // Coisas a meio que se perdiam ao recarregar: um treino a ser corrigido, uma janela aberta, texto por guardar
  const halfway = () => isTyping() || modalOpen() || location.hash.endsWith('/editar')
    || [...view.querySelectorAll('input:not([type="checkbox"], [type="radio"]), textarea')].some((x) => x.value !== x.defaultValue);

  // Atualiza sozinha quando há uma versão nova, o que recarrega a página. Durante um treino mostra só um aviso, para não
  // recarregar a meio de uma série. Se houver alguma coisa a meio, espera: volta a ver quando mudas de ecrã, quando sais ou
  // voltas à app, quando acabas um treino e a cada minuto.
  function tryUpdate() {
    if (stale) { if (!halfway()) location.reload(); return; }
    const w = reg?.waiting;
    const bar = document.getElementById('update-bar');
    if (!w || !sw.controller) { bar?.remove(); return; }
    if (!local.active) { if (!halfway()) w.postMessage('skipWaiting'); return; }
    if (bar) return;
    const div = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'update-bar', className: 'update-bar' }));
    div.innerHTML = '<span>Há uma versão nova da app.</span><button class="btn primary small">Atualizar</button>';
    div.querySelector('button').onclick = () => { document.activeElement?.blur(); reg.waiting?.postMessage('skipWaiting'); };
  }

  sw.register('./sw.js').then((r) => {
    reg = r;
    tryUpdate();
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      nw?.addEventListener('statechange', () => { if (nw.state === 'installed') tryUpdate(); });
    });
    // Procura versões novas ao abrir, ao voltar à app e de hora a hora
    const look = () => reg.update().catch(() => {});
    look();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); });
    setInterval(look, 60 * 60 * 1000);
    window.addEventListener('hashchange', () => setTimeout(tryUpdate, 0));
    window.addEventListener('forja-update', tryUpdate);
    document.addEventListener('visibilitychange', tryUpdate);
    setInterval(tryUpdate, 60000);
  }).catch((e) => console.warn('SW', e));
  sw.addEventListener('controllerchange', () => {
    if (first) { first = false; return; }
    stale = true;
    tryUpdate();
  });
}

// Nenhum formulário envia nada por si (sem isto, carregar em Enter na calculadora de 1RM recarregava a app)
document.addEventListener('submit', (e) => e.preventDefault());

render();
buildRest();

// Copia para os treinos já guardados as notas de execução que ainda não tinham (ex.: um braço de cada vez).
// Só percorre os treinos se houver treinos, notas ou lembretes novos desde a última vez. Com a sincronização ligada, só
// depois de ela acabar: antes disso, os treinos daqui podem estar atrasados, e gravá-los apagava uma correção que
// estivesse à espera no GitHub.
function annotateSaved() {
  const stamp = () => ['sessions', 'exerciseNotes', 'reminders'].map((c) => Object.values(state[c]).reduce((m, x) => Math.max(m, x.updatedAt || 0), 0)).join();
  if (local.notesAt === stamp()) return;
  try {
    for (const sess of E.sessions()) {
      if (!E.lacksNotes(sess)) continue;
      const c = structuredClone(sess);
      if (E.annotateSession(c)) put('sessions', c.id, c, { auto: true });
    }
  } catch (e) { console.error(e); }
  local.notesAt = stamp();
  persistLocal();
}

// O resto fica para depois de o primeiro ecrã aparecer
const later = window.requestIdleCallback ? (fn) => requestIdleCallback(fn, { timeout: 3000 }) : (fn) => setTimeout(fn, 300);
later(() => {
  tidy().catch((e) => console.error(e));
  loadInbox({ force: true }).finally(() => { if (syncConfigured()) syncNow(); else annotateSaved(); });
  for (const name of Object.keys(LAZY)) if (!views[name]) fetchView(name).catch(() => {});
});
