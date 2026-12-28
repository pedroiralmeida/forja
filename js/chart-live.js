// Gráfico interativo, do Progresso e do ecrã de cada exercício: passa-se o dedo ou o rato para ver cada treino, faz-se zoom,
// anda-se para trás no tempo e abre-se em ecrã inteiro. Os gráficos simples, sem nada disto, estão em charts.js.
import { esc, fmtNum, fmtDate, todayISO, isoToMs, clamp, DAY_MS } from './util.js';
import { icons } from './ui.js';

const RANGES = [['m1', 31, '1 mês'], ['m3', 92, '3 meses'], ['y1', 366, '1 ano'], ['all', 0, 'Tudo']];
const SINCE = { m1: 'no último mês', m3: 'nos últimos 3 meses', y1: 'no último ano' };
const MIN_SPAN = 12 * DAY_MS; // o máximo de zoom
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const coarse = matchMedia('(pointer: coarse)');
const isoOf = (ms) => todayISO(new Date(ms));
const soft = (k) => 1 - (1 - k) ** 3;
const px = (v) => Math.round(v * 10) / 10;

// O que está escolhido em cada gráfico (vista, intervalo, zoom, treino). Fica fora do gráfico para os redesenhos do ecrã não o perderem
const states = new Map();
let serial = 0;

// A dica de como se usa aparece só até mexeres num gráfico pela primeira vez
const known = () => { try { return !!localStorage.getItem('forja.grafico'); } catch (e) { return true; } };
function learnt() {
  if (known()) return;
  try { localStorage.setItem('forja.grafico', '1'); } catch (e) { /* aparece outra vez da próxima */ }
}

// ---------- Eixos ----------
// Passo redondo entre as linhas da grelha. Com min (reps, segundos), só números inteiros
function niceStep(span, count, min = 0) {
  const raw = Math.max(span / count, min, 1e-6);
  const mag = 10 ** Math.floor(Math.log10(raw) + 1e-9);
  const r = raw / mag - 1e-9;
  return (r > 5 ? 10 : r > 2.5 || (min && r > 2) ? 5 : r > 2 ? 2.5 : r > 1 ? 2 : 1) * mag;
}

// Datas do eixo: de tantos em tantos dias, semanas (às segundas) ou meses, conforme o espaço que houver
function dateTicks(x0, x1, width, gap) {
  const max = Math.max(2, Math.floor(width / gap));
  const days = (x1 - x0) / DAY_MS;
  const out = [];
  const step = [1, 2, 7, 14].find((n) => days / n <= max);
  const d = new Date(x0);
  if (step) {
    const num = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS) + 3; // dias contados de segunda em segunda
    let off = (step - (num % step)) % step;
    for (;; off += step) {
      const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + off).getTime();
      if (x > x1) return out;
      if (x >= x0) out.push({ x, text: fmtDate(isoOf(x)) });
    }
  }
  const months = [1, 2, 3, 6, 12, 24, 60].find((n) => days / 30.4 / n <= max) || 120;
  let m = Math.ceil((d.getFullYear() * 12 + d.getMonth()) / months) * months;
  for (;; m += months) {
    const x = new Date(Math.floor(m / 12), m % 12, 1).getTime();
    if (x > x1) return out;
    if (x < x0) continue;
    out.push({ x, text: m % 12 === 0 ? `${m / 12}` : fmtDate(isoOf(x), { month: 'short' }).replace('.', '') }); // em janeiro, o ano
  }
}

// Posição do primeiro ponto com x >= v (os pontos estão por ordem)
function firstAt(points, v) {
  let lo = 0;
  let hi = points.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (points[mid].x < v) lo = mid + 1; else hi = mid;
  }
  return lo;
}

// cfg: { key, title, views: [{ id, name, data() }], view, onView(id) }
// data(): {
//   label      o que o gráfico mostra, para leitores de ecrã
//   series     [{ kind: 'line' | 'step' | 'dots', color, points: [{ x, y }], area, soft, ring }]
//   items      os treinos onde o cursor pára: [{ x, marks: [{ y, color }] }], por ordem
//   goals      [{ y, name }]            linhas dos objetivos
//   spans      [{ from, to }]           dias de deload (datas ISO)
//   future     { x0, y0, x1, y1 }       previsão, a tracejado
//   legend     [{ kind, color, text }]
//   yFmt, yFix: [min, max], floor (nada abaixo disto), zero (a escala começa em 0), minStep, minSpan
//   read(i, since)  o que se lê por cima do gráfico, para o treino i ou, sem i, para hoje: { label, values: [{ text, unit, name, color }],
//              note, href }. since: { x, text } é o princípio do intervalo escolhido ("no último mês"), ou null se se vê tudo
//   empty      texto quando não há nada para mostrar
// }
export function liveChart(host, cfg) {
  let st = states.get(cfg.key);
  if (!st) states.set(cfg.key, st = { view: cfg.view, range: 'all', dom: null, at: null, ahead: true, shown: '' });
  if (!cfg.views.some((v) => v.id === st.view)) st.view = cfg.views[0].id;
  const id = `lc${++serial}`;

  host.classList.add('lc');
  host.innerHTML = `
    <div class="lc-head"><div class="lc-read"></div>
      <div class="lc-tools"><button class="icon-btn" data-lc="full" aria-label="Ver em ecrã inteiro" title="Ecrã inteiro">${icons.expand}</button></div></div>
    ${cfg.views.length > 1 ? `<div class="lc-views" role="group" aria-label="O que mostrar">${cfg.views.map((v) => `<button class="chip" data-lc="view" data-v="${v.id}">${esc(v.name)}</button>`).join('')}</div>` : ''}
    <div class="lc-plot" tabindex="0" role="slider" aria-orientation="horizontal"></div>
    <div class="lc-legend"></div>
    <div class="lc-foot"></div>
    ${known() ? '' : `<p class="lc-hint">${coarse.matches ? 'Passa o dedo no gráfico para veres cada treino. Com dois dedos fazes zoom.' : 'Passa o rato no gráfico para veres cada treino. Em ecrã inteiro, a roda do rato faz zoom.'}</p>`}`;
  const $ = (s) => host.querySelector(s);
  const plot = $('.lc-plot');

  let data; // o que a vista atual mostra
  let ext; // [primeiro, último] instante que se pode ver
  let dom; // o que se está a ver agora
  let y = null; // escala vertical no ecrã, a caminho da que os pontos à vista pedem
  let box = { W: 0, H: 0, l: 0, r: 0, t: 0, b: 0 };
  let hover = -1;
  let raf = 0;
  let last = 0;
  let tween = null; // zoom animado
  let glide = 0; // velocidade com que o gráfico continua a andar depois de o largares (ms de calendário por ms)
  let reveal = 1; // a linha aparece da esquerda para a direita
  let svg; let main; let cur;

  // ---------- Dados e intervalo ----------
  function load(animate) {
    data = cfg.views.find((v) => v.id === st.view).data();
    const xs = data.items.map((i) => i.x);
    const today = isoToMs(todayISO());
    const from = xs.length ? Math.min(...xs) : today - 30 * DAY_MS;
    const now = Math.max(today, xs.length ? xs[xs.length - 1] : today);
    data.now = now;
    const to = data.future && st.ahead ? Math.max(now, data.future.x1) : now;
    const air = Math.max(DAY_MS, (to - from) * 0.025);
    ext = [from - air, to + air];
    if (ext[1] - ext[0] < 14 * DAY_MS) { const c = (ext[0] + ext[1]) / 2; ext = [c - 7 * DAY_MS, c + 7 * DAY_MS]; }
    if (st.range !== 'all' && !ranges().some(([r]) => r === st.range)) st.range = 'all';
    dom = st.dom ? fit(st.dom) : rangeDom(st.range);
    y = null;
    hover = -1;
    tween = null;
    glide = 0;
    reveal = animate && !calm.matches && xs.length > 1 ? 0 : 1;
    // O que está escolhido noutra vista pode não existir nesta
    if (st.at !== null && !data.items.some((i) => i.x === st.at)) st.at = null;
    plot.setAttribute('aria-label', data.label);
    plot.setAttribute('aria-valuemin', 0);
    plot.setAttribute('aria-valuemax', Math.max(0, data.items.length - 1));
    $('.lc-legend').innerHTML = (data.legend || []).map((l) => `<span><i class="lg-${l.kind}"${l.color ? ` style="--c:${l.color}"` : ''}></i>${esc(l.text)}</span>`).join('');
    host.querySelectorAll('[data-lc="view"]').forEach((b) => { const on = b.dataset.v === st.view; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    foot();
    read();
    mount();
    draw();
  }

  // Só os intervalos que cortam alguma coisa
  const ranges = () => RANGES.filter(([, days]) => !days || (data.now - ext[0]) / DAY_MS > days * 1.1);
  function rangeDom(r) {
    const days = RANGES.find(([k]) => k === r)[1];
    const from = days ? data.now - days * DAY_MS : ext[0];
    // A previsão pode ir muito longe: não ocupa mais de um terço do que se vê
    return fit([from, Math.min(ext[1], data.now + Math.max(DAY_MS, (data.now - from) * 0.5))]);
  }
  function fit([a, b]) {
    const span = clamp(b - a, Math.min(MIN_SPAN, ext[1] - ext[0]), ext[1] - ext[0]);
    if (b - a !== span) { const c = (a + b) / 2; a = c - span / 2; }
    a = clamp(a, ext[0], ext[1] - span);
    return [a, a + span];
  }
  const zoomed = () => dom[1] - dom[0] < (ext[1] - ext[0]) * 0.985;

  function foot() {
    const rr = ranges();
    $('.lc-foot').innerHTML = `${rr.length > 1 ? `<div class="lc-ranges" role="group" aria-label="Intervalo">${rr.map(([k, , label]) => `<button data-lc="range" data-v="${k}" aria-pressed="${!st.dom && st.range === k}">${label}</button>`).join('')}</div>` : ''}
      ${data.future ? `<button class="lc-ahead" data-lc="ahead" aria-pressed="${st.ahead}"><i style="--c:${data.future.color}"></i>Previsão</button>` : ''}`;
  }

  // ---------- Leitura por cima do gráfico ----------
  const selected = () => (hover >= 0 ? hover : st.at === null ? -1 : data.items.findIndex((i) => i.x === st.at));
  function read() {
    const i = selected();
    // Sem treino escolhido, compara com o princípio do intervalo que se está a ver
    const days = st.dom ? 0 : RANGES.find(([k]) => k === st.range)[1];
    const r = data.read(i < 0 ? null : i, days ? { x: data.now - days * DAY_MS, text: SINCE[st.range] } : null);
    const one = r.values.length === 1;
    $('.lc-read').innerHTML = `<p class="lc-label">${esc(r.label)}</p>
      <div class="lc-values">${r.values.map((v) => `<p class="lc-value ${one ? 'big' : ''}">${v.name ? `<span class="lc-key">${v.color ? `<i style="background:${v.color}"></i>` : ''}${esc(v.name)}</span>` : ''}<span class="num">${esc(v.text)}${v.unit ? `<small>${esc(v.unit)}</small>` : ''}</span></p>`).join('')}</div>
      <p class="lc-note">${r.note ? esc(r.note) : ''}${r.href && hover < 0 ? ` <a class="link" href="${esc(r.href)}">Ver treino</a>` : ''}${i >= 0 && hover < 0 ? ' <button class="link" data-lc="clear">Voltar a hoje</button>' : ''}</p>`;
    plot.setAttribute('aria-valuenow', i < 0 ? Math.max(0, data.items.length - 1) : i);
    plot.setAttribute('aria-valuetext', `${r.label}: ${r.values.map((v) => `${v.name ? `${v.name} ` : ''}${v.text}${v.unit || ''}`).join(', ')}. ${r.note || ''}`);
  }
  function choose(i, keep = true) {
    const was = `${selected()} ${hover < 0}`;
    if (keep) { st.at = i < 0 ? null : data.items[i].x; hover = -1; } else hover = i;
    if (`${selected()} ${hover < 0}` === was) return;
    read();
    cursor();
    learnt();
  }

  // ---------- Desenho ----------
  const X = (x) => box.l + ((x - dom[0]) / (dom[1] - dom[0])) * (box.W - box.l - box.r);
  const Y = (v) => box.t + (1 - (v - y[0]) / (y[1] - y[0])) * (box.H - box.t - box.b);
  const atX = (p) => dom[0] + ((p - box.l) / (box.W - box.l - box.r)) * (dom[1] - dom[0]);
  const text = () => (box.H > 420 ? 14 : 12); // letra dos eixos
  const steps = () => Math.max(3, Math.round((box.H - box.t - box.b) / (text() * 4)));

  // Escala vertical para o que está à vista: os pontos, a linha onde ela entra e sai, os objetivos e a previsão
  function wantedY() {
    if (data.yFix) return data.yFix;
    let lo = Infinity;
    let hi = -Infinity;
    const see = (v) => { if (v < lo) lo = v; if (v > hi) hi = v; };
    for (const s of data.series) {
      const p = s.points;
      const a = firstAt(p, dom[0]);
      const b = firstAt(p, dom[1]);
      for (let i = a; i < b; i++) see(p[i].y);
      if (s.kind !== 'dots') {
        if (a > 0) see(p[a - 1].y);
        if (b < p.length) see(p[b].y);
      }
    }
    for (const g of data.goals || []) see(g.y);
    if (data.zero) see(0);
    if (lo > hi) { lo = 0; hi = 1; }
    const min = data.minSpan || 4;
    if (hi - lo < min) { const c = (hi + lo) / 2; lo = c - min / 2; hi = c + min / 2; }
    const pad = (hi - lo) * 0.09;
    return [data.floor === undefined ? lo - pad : Math.max(data.floor - pad * 0.6, lo - pad), hi + pad];
  }

  function paint() {
    if (!svg) return;
    const { W, H, l, r, t, b } = box;
    const right = W - r;
    const base = H - b;
    const fs = text();
    const want = wantedY();
    let out = '';
    // Grelha
    const step = niceStep(want[1] - want[0], steps(), data.minStep);
    for (let v = Math.ceil(Math.max(y[0], data.floor ?? -Infinity) / step - 1e-9) * step; v <= y[1] + 1e-9; v += step) {
      const yy = px(Y(v));
      if (yy > base + 1 || yy < t - 1) continue;
      out += `<line class="lc-line" x1="${l}" x2="${right}" y1="${yy}" y2="${yy}"/><text class="lc-axis" x="${l - 8}" y="${yy + fs * 0.35}" text-anchor="end">${esc(data.yFmt(Math.round(v * 100) / 100 || 0))}</text>`;
    }
    for (const k of dateTicks(dom[0], dom[1], right - l, fs * 4.6)) {
      const xx = px(X(k.x));
      const anchor = xx < l + 16 ? 'start' : xx > right - 16 ? 'end' : 'middle';
      out += `<text class="lc-axis lc-day" x="${xx}" y="${H - 6}" text-anchor="${anchor}">${esc(k.text)}</text>`;
    }
    out += `<g clip-path="url(#${id}c)">`;
    // Deload
    let names = '';
    for (const s of data.spans || []) {
      const a = X(isoToMs(s.from) - DAY_MS / 2);
      const z = X(isoToMs(s.to) + DAY_MS / 2);
      if (z < l || a > right) continue;
      out += `<rect class="lc-span" x="${px(a)}" y="${t}" width="${px(z - a)}" height="${base - t}" rx="4"/>`;
      if (z - a > 14) names += `<text class="lc-name" x="${px(clamp((a + z) / 2, l + 24, right - 24))}" y="${base - 8}" text-anchor="middle">deload</text>`;
    }
    // Objetivos
    let above = -99;
    for (const g of [...(data.goals || [])].sort((p, q) => q.y - p.y)) {
      const yy = px(Y(g.y));
      if (yy < t - 2 || yy > base) continue;
      out += `<line class="lc-goal" x1="${l}" x2="${right}" y1="${yy}" y2="${yy}"/>`;
      // O nome fica por cima da linha; se não couber entre as duas, passa para baixo
      const low = yy - fs - 4 < Math.max(t - fs, above);
      names += `<text class="lc-name strong" x="${l + 4}" y="${px(low ? yy + fs + 3 : yy - 5)}">${esc(g.name)}</text>`;
      above = low ? yy + fs + 6 : yy + 2;
    }
    // Previsão
    const f = data.future && st.ahead ? data.future : null;
    if (f) out += `<line class="lc-future" x1="${px(X(f.x0))}" y1="${px(Y(f.y0))}" x2="${px(X(f.x1))}" y2="${px(Y(f.y1))}" style="stroke:${f.color}"/>`;
    // Linhas e pontos
    let dots = '';
    for (const s of data.series) {
      const p = s.points;
      const a = Math.max(0, firstAt(p, dom[0]) - 1);
      const z = Math.min(p.length, firstAt(p, dom[1]) + 1);
      if (s.kind !== 'dots' && z - a > 1) {
        let d = '';
        for (let i = a; i < z; i++) {
          const xx = px(X(p[i].x));
          const yy = px(Y(p[i].y));
          d += i === a ? `M${xx},${yy}` : s.kind === 'step' ? `H${xx}V${yy}` : `L${xx},${yy}`;
        }
        if (s.area) out += `<path d="${d}V${base}H${px(X(p[a].x))}Z" fill="url(#${id}f)"/>`;
        out += `<path class="lc-path" d="${d}" style="stroke:${s.color}"/>`;
      }
      if (s.kind === 'dots' || s.dots) {
        // Com os treinos muito juntos os pontos tapavam a linha: ficam só os dos gráficos feitos de pontos, e mais pequenos
        const room = (right - l) / Math.max(1, z - a);
        const rr = room < 9 ? 2 : room < 14 ? 3 : 4;
        if (rr > 2 || s.kind === 'dots') for (let i = a; i < z; i++) dots += `<circle class="lc-dot ${s.soft ? 'soft' : ''} ${s.ring ? 'ring' : ''} ${rr === 2 ? 'tiny' : ''}" cx="${px(X(p[i].x))}" cy="${px(Y(p[i].y))}" r="${rr}" style="--c:${s.color}"/>`;
      }
    }
    // Treinos de deload: uma marca em baixo, sem valor, para se poder carregar neles
    for (const i of data.items) if (!i.marks.length && i.x >= dom[0] && i.x <= dom[1]) dots += `<circle class="lc-dot light" cx="${px(X(i.x))}" cy="${base - fs - 18}" r="4"/>`;
    out += `${dots}</g>${names}`;
    main.innerHTML = out;
    svg.querySelector('clipPath rect').setAttribute('width', px((W - l - r + 12) * soft(reveal)));
    cursor();
  }

  function cursor() {
    if (!cur) return;
    const i = selected();
    const it = data.items[i];
    if (!it || it.x < dom[0] || it.x > dom[1]) { cur.innerHTML = ''; clear(-999, 0); return; }
    const { W, H, l, r, t, b } = box;
    const xx = px(X(it.x));
    const label = fmtDate(isoOf(it.x), { weekday: 'short', day: 'numeric', month: 'short' }).replace('.', '');
    const w = label.length * text() * 0.52 + 14;
    const lx = clamp(xx - w / 2, 0, W - w);
    clear(lx + w / 2, w / 2);
    cur.innerHTML = `<line class="lc-cross" x1="${xx}" x2="${xx}" y1="${t}" y2="${H - b}"/>
      ${it.marks.map((m) => `<circle class="lc-dot hot" cx="${xx}" cy="${px(Y(m.y))}" r="6" style="--c:${m.color}"/>`).join('') || `<circle class="lc-dot light hot" cx="${xx}" cy="${H - b - text() - 18}" r="6"/>`}
      <rect class="lc-flag" x="${px(lx)}" y="${H - b + 5}" width="${px(w)}" height="${text() + 9}" rx="5"/><text class="lc-flag-text" x="${px(lx + w / 2)}" y="${H - 6}" text-anchor="middle">${esc(label)}</text>`;
  }

  // Esconde as datas do eixo que ficariam meio tapadas pela etiqueta do treino escolhido
  function clear(mid, half) {
    for (const e of main.querySelectorAll('.lc-day')) {
      const at = { start: 1, end: -1 }[e.getAttribute('text-anchor')] || 0;
      const off = Number(e.getAttribute('x')) + at * text() * 1.4 - mid;
      e.style.visibility = Math.abs(off) < half + text() * 1.5 ? 'hidden' : '';
    }
  }

  // Um só ciclo de desenho para o zoom, a inércia, a escala vertical e a entrada. Pára quando não há nada a mexer
  function draw() {
    if (!raf && box.W) raf = requestAnimationFrame(frame);
  }
  function frame(t) {
    raf = 0;
    if (!host.isConnected) return;
    const dt = last ? Math.min(50, t - last) : 16;
    let more = false;
    if (tween) {
      if (!tween.t0) tween.t0 = t;
      const k = Math.min(1, (t - tween.t0) / 280);
      dom = tween.from.map((v, i) => v + (tween.to[i] - v) * soft(k));
      if (k < 1) more = true; else tween = null;
    } else if (glide) {
      const was = dom[0];
      dom = fit([dom[0] + glide * dt, dom[1] + glide * dt]);
      glide *= 0.994 ** dt;
      if (Math.abs(glide) * 300 < (dom[1] - dom[0]) / box.W || dom[0] === was) glide = 0; else more = true;
      st.dom = dom;
    }
    const want = wantedY();
    if (!y || calm.matches) y = [...want];
    else {
      const k = 1 - Math.exp(-dt / 55);
      const tiny = (want[1] - want[0]) / 600;
      y = y.map((v, i) => (Math.abs(want[i] - v) < tiny ? want[i] : v + (want[i] - v) * k));
      if (y[0] !== want[0] || y[1] !== want[1]) more = true;
    }
    if (reveal < 1) { reveal = Math.min(1, reveal + dt / 650); more = more || reveal < 1; }
    paint();
    last = more ? t : 0;
    if (more) raf = requestAnimationFrame(frame);
  }

  // ---------- Zoom ----------
  function show(to, how) {
    glide = 0;
    st.dom = how === 'range' ? null : to;
    if (selected() < 0) read();
    if (calm.matches) { tween = null; dom = to; } else tween = { from: [...dom], to };
    foot();
    draw();
  }
  function zoom(factor, centre = (dom[0] + dom[1]) / 2, now = false) {
    const [a, b] = tween ? tween.to : dom;
    const to = fit([centre - (centre - a) * factor, centre + (b - centre) * factor]);
    if (!now) { show(to); return; }
    tween = null; glide = 0; dom = to; st.dom = to;
    marks();
    draw();
  }
  // Com zoom à mão, nenhum dos intervalos está escolhido
  const marks = () => host.querySelectorAll('[data-lc="range"]').forEach((x) => x.setAttribute('aria-pressed', !st.dom && st.range === x.dataset.v));
  function pan(from, dx) {
    const shift = (dx / (box.W - box.l - box.r)) * (from[1] - from[0]);
    dom = fit([from[0] - shift, from[1] - shift]);
    st.dom = dom;
    marks();
    draw();
  }
  function reset(centre) {
    if (zoomed()) { st.range = 'all'; show(rangeDom('all'), 'range'); } else zoom(0.4, centre);
  }

  // ---------- Dedo e rato ----------
  // Um dedo: vê os treinos; com zoom, anda no tempo (e um toque demorado volta a ver os treinos). Dois dedos: zoom.
  // Rato: passar por cima vê, arrastar anda no tempo, a roda faz zoom (fora do ecrã inteiro só com Ctrl, para não prender a página)
  const nearest = (p) => {
    const v = atX(p);
    let best = -1;
    data.items.forEach((it, i) => { if (it.x >= dom[0] && it.x <= dom[1] && (best < 0 || Math.abs(it.x - v) <= Math.abs(data.items[best].x - v))) best = i; });
    return best;
  };
  const fingers = new Map();
  let g = null; // gesto em curso
  let tap = { t: 0, x: 0 };
  let left = 0;
  const at = (e) => e.clientX - left;

  plot.addEventListener('pointerdown', (e) => {
    if (e.button || !data.items.length) return;
    left = plot.getBoundingClientRect().left;
    glide = 0;
    fingers.set(e.pointerId, at(e));
    if (fingers.size === 2) {
      clearTimeout(g?.hold);
      const [p1, p2] = [...fingers.values()];
      tween = null;
      g = { mode: 'pinch', u1: atX(p1), u2: atX(p2) };
      return;
    }
    if (fingers.size > 2) return;
    const x = at(e);
    g = { mode: '', x, y: e.clientY, px: x, t: e.timeStamp, v: 0, dom: [...dom], mouse: e.pointerType === 'mouse' };
    if (g.mouse) plot.setPointerCapture(e.pointerId);
    else if (zoomed()) g.hold = setTimeout(() => { if (g && !g.mode) { g.mode = 'look'; choose(nearest(g.x)); } }, 320);
  });
  plot.addEventListener('pointermove', (e) => {
    if (!data.items.length) return;
    if (!fingers.has(e.pointerId)) { // rato sem carregar
      if (e.pointerType === 'mouse') { left = plot.getBoundingClientRect().left; choose(nearest(at(e)), false); }
      return;
    }
    const x = at(e);
    fingers.set(e.pointerId, x);
    if (!g) return;
    if (g.mode === 'pinch') {
      const [p1, p2] = [...fingers.values()];
      if (Math.abs(p2 - p1) < 12) return;
      const k = (g.u2 - g.u1) / (p2 - p1);
      dom = fit([g.u1 - (p1 - box.l) * k, g.u1 + (box.W - box.r - p1) * k]);
      st.dom = dom;
      marks();
      draw();
      return;
    }
    if (!g.mode && Math.abs(e.clientY - g.y) > 12 && Math.abs(x - g.x) < Math.abs(e.clientY - g.y)) { // está a rolar a página, não a tocar
      clearTimeout(g.hold);
      g.mode = 'none';
    }
    if (!g.mode && Math.abs(x - g.x) > (g.mouse ? 3 : 7)) {
      clearTimeout(g.hold);
      g.mode = zoomed() ? 'pan' : g.mouse ? 'none' : 'look';
      g.x = x;
      if (g.mode === 'pan') { tween = null; hover = -1; plot.classList.add('grab'); }
    }
    if (g.mode === 'look') choose(nearest(x));
    else if (g.mode === 'pan') {
      const dt = Math.max(1, e.timeStamp - g.t);
      g.v = g.v * 0.6 + ((x - g.px) / dt) * 0.4;
      g.px = x;
      g.t = e.timeStamp;
      pan(g.dom, x - g.x);
    }
  });
  const lift = (e) => {
    if (!fingers.delete(e.pointerId) || !g) return;
    clearTimeout(g.hold);
    plot.classList.remove('grab');
    const was = g;
    g = fingers.size ? { mode: 'none' } : null; // a levantar o segundo dedo, o que sobra já não faz nada
    if (e.type === 'pointercancel') return;
    if (was.mode === 'pan') {
      if (!calm.matches && e.timeStamp - was.t < 60 && Math.abs(was.v) > 0.15) { glide = -was.v * ((dom[1] - dom[0]) / (box.W - box.l - box.r)); draw(); }
    } else if (!was.mode) {
      const x = at(e);
      const twice = e.timeStamp - tap.t < 320 && Math.abs(x - tap.x) < 30;
      tap = twice ? { t: 0, x: 0 } : { t: e.timeStamp, x };
      if (twice) { reset(atX(x)); return; }
      const i = nearest(x);
      hover = -1;
      choose(i >= 0 && data.items[i].x === st.at ? -1 : i);
    }
  };
  plot.addEventListener('pointerup', lift);
  plot.addEventListener('pointercancel', lift);
  plot.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !fingers.size) choose(-1, false); });
  // Enquanto se vê, se anda ou se faz zoom no gráfico, a página não rola
  plot.addEventListener('touchmove', (e) => { if (e.cancelable && (e.touches.length > 1 || (g && g.mode && g.mode !== 'none'))) e.preventDefault(); }, { passive: false });
  plot.addEventListener('contextmenu', (e) => { if (coarse.matches) e.preventDefault(); });
  plot.addEventListener('wheel', (e) => {
    if (!data.items.length) return;
    left = plot.getBoundingClientRect().left;
    const side = e.shiftKey ? e.deltaY : e.deltaX;
    if (Math.abs(side) > Math.abs(e.shiftKey ? 0 : e.deltaY)) {
      if (!zoomed()) return;
      e.preventDefault();
      pan([...dom], -side);
    } else if (full || e.ctrlKey || e.metaKey) {
      e.preventDefault();
      zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * (e.ctrlKey ? 0.006 : 0.0018)), atX(at(e)), true);
    }
  }, { passive: false });
  plot.addEventListener('keydown', (e) => {
    const n = data.items.length;
    if (!n) return;
    const i = selected();
    const go = { ArrowLeft: i < 0 ? n - 1 : Math.max(0, i - 1), ArrowRight: i < 0 ? n - 1 : Math.min(n - 1, i + 1), Home: 0, End: n - 1 }[e.key];
    if (go !== undefined) {
      choose(go);
      const { x } = data.items[go]; // o treino escolhido tem de estar à vista
      if (x < dom[0] || x > dom[1]) { const half = (dom[1] - dom[0]) / 2; show(fit([x - half, x + half])); }
    } else if (e.key === '+' || e.key === '=') zoom(0.7);
    else if (e.key === '-') zoom(1.4);
    else if (e.key === '0') { st.range = 'all'; show(rangeDom('all'), 'range'); }
    else if (e.key === 'f') toggleFull();
    else if (e.key === 'Escape' && st.at !== null) choose(-1);
    else return;
    e.preventDefault();
    if (e.key === 'Escape') e.stopPropagation();
  });

  host.addEventListener('click', (e) => {
    const b = e.target.closest('[data-lc]');
    if (!b) return;
    const { lc, v } = b.dataset;
    if (lc === 'full') toggleFull();
    else if (lc === 'clear') choose(-1);
    else if (lc === 'view' && v !== st.view) setView(v);
    else if (lc === 'range') { st.range = v; show(rangeDom(v), 'range'); }
    else if (lc === 'ahead') {
      st.ahead = !st.ahead;
      const old = [...dom];
      load(false);
      host.querySelector('[data-lc="ahead"]')?.focus({ preventScroll: true });
      if (!st.dom && !calm.matches) { const to = dom; dom = old; tween = { from: old, to }; }
    }
  });
  function setView(v, tell = true) {
    st.view = v;
    st.dom = null;
    load(true);
    host.querySelector(`[data-lc="view"][data-v="${v}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: calm.matches ? 'auto' : 'smooth' });
    if (tell) cfg.onView?.(v);
  }

  // ---------- Ecrã inteiro ----------
  // Usa o ecrã inteiro do browser e, no telemóvel, deita o ecrã. Onde isso não existe (iPhone), tapa a página toda
  let full = false;
  let back = null;
  function toggleFull() { if (full) closeFull(); else openFull(); }
  async function openFull() {
    full = true;
    host.classList.add('is-full');
    document.documentElement.classList.add('has-full');
    tools();
    if (host.requestFullscreen) {
      try {
        await host.requestFullscreen({ navigationUI: 'hide' });
        if (coarse.matches && window.innerHeight > window.innerWidth) await screen.orientation.lock('landscape');
      } catch (e) { /* sem ecrã inteiro ou sem rotação: fica a tapar a página */ }
    }
    if (full && document.fullscreenElement !== host) {
      document.addEventListener('keydown', onEsc);
      if (window.CloseWatcher) { back = new CloseWatcher(); back.onclose = closeFull; }
    }
  }
  const onEsc = (e) => { if (e.key === 'Escape') closeFull(); };
  function closeFull() {
    if (!full) return;
    full = false;
    host.classList.remove('is-full');
    document.documentElement.classList.remove('has-full');
    document.removeEventListener('keydown', onEsc);
    back?.destroy();
    back = null;
    if (document.fullscreenElement === host) document.exitFullscreen().catch(() => {});
    tools();
    window.dispatchEvent(new Event('forja-full-off'));
  }
  function tools() {
    const b = $('[data-lc="full"]');
    const label = full ? 'Sair do ecrã inteiro' : 'Ver em ecrã inteiro';
    b.innerHTML = full ? icons.close : icons.expand;
    b.setAttribute('aria-label', label);
    b.title = label;
  }
  host.addEventListener('fullscreenchange', () => { if (document.fullscreenElement !== host) closeFull(); });
  host.closest('.view-inner')?.addEventListener('forja-leave', closeFull);

  // ---------- Tamanho ----------
  new ResizeObserver(([e]) => {
    const W = Math.round(e.contentRect.width);
    const H = Math.round(e.contentRect.height);
    if (!W || !H || (W === box.W && H === box.H)) return;
    box = { W, H };
    y = null;
    if (!mount()) return;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    frame(performance.now()); // já, antes de o ecrã ser pintado, para não piscar
  }).observe(plot);
  // Prepara o desenho para o tamanho e para a vista atuais. À esquerda fica o espaço do número mais comprido do eixo
  function mount() {
    if (!box.W) return false;
    if (!data.items.length) {
      plot.innerHTML = `<p class="chart-empty">${esc(data.empty || 'Ainda sem dados.')}</p>`;
      svg = main = cur = null;
      return false;
    }
    if (!svg) {
      plot.innerHTML = `<svg aria-hidden="true"><defs><clipPath id="${id}c"><rect y="0"/></clipPath><linearGradient id="${id}f" x1="0" x2="0" y1="0" y2="1"><stop offset="0" class="lc-fill"/><stop offset="1" class="lc-fill end"/></linearGradient></defs><g></g><g></g></svg>`;
      svg = plot.firstElementChild;
      [main, cur] = svg.querySelectorAll(':scope > g');
    }
    svg.setAttribute('viewBox', `0 0 ${box.W} ${box.H}`);
    const fs = text();
    svg.style.setProperty('--lc-fs', `${fs}px`);
    svg.style.setProperty('--lc-c', data.color);
    const want = wantedY();
    const step = niceStep(want[1] - want[0], Math.max(3, Math.round((box.H - 50) / (fs * 4))), data.minStep);
    const long = Math.max(...[want[0], want[1]].map((v) => data.yFmt(Math.round(v / step) * step).length));
    box.l = Math.round(long * fs * 0.56 + 12);
    box.r = 12;
    box.t = 12;
    box.b = fs + 16;
    const clip = svg.querySelector('clipPath rect');
    clip.setAttribute('x', box.l - 6);
    clip.setAttribute('height', box.H - box.b + 1);
    return true;
  }

  const first = st.shown !== st.view;
  load(first);
  st.shown = st.view;
  return { setView: (v) => { if (v !== st.view) setView(v, false); }, view: () => st.view };
}
