// Registo da proteína do dia, por refeição: alimentos com porções (− e + de meia em meia, ou escritas à mão),
// alimentos escritos à mão, mudar as porções de um alimento já registado, acerto do total e desfazer.
// Cada alimento fica guardado em habits[dia].foods com a refeição (meal), para o histórico ficar completo.
import * as E from './engine.js';
import { put, list, setSettings } from './store.js';
import { toast, rerender, modal } from './ui.js';
import { esc, fmtNum, parseNum, uid, todayISO, addDays } from './util.js';
import { MEAL_SLOTS } from './data.js';

// Proteína aproximada por porção. g: null usa o valor da whey nas definições.
// meals: refeições em que o alimento costuma entrar. Cada refeição mostra os seus alimentos (e os que já lá
// registaste); a pesquisa encontra todos. cat: secção onde o alimento aparece.
const PL = ['pa', 'lanche'], AJ = ['almoco', 'jantar'], LAJ = ['lanche', 'almoco', 'jantar'], ALL = ['pa', 'almoco', 'lanche', 'jantar'];
export const FOOD_SECTIONS = [
  { id: 'carne', name: 'Carne e peixe' },
  { id: 'lact', name: 'Ovos e lacticínios' },
  { id: 'pao', name: 'Pão e cereais' },
  { id: 'acomp', name: 'Arroz, massa e batata' },
  { id: 'legumes', name: 'Legumes e sopa' },
  { id: 'fruta', name: 'Fruta' },
  { id: 'snacks', name: 'Frutos secos e snacks' },
  { id: 'sup', name: 'Suplementos' },
  { id: 'pratos', name: 'Pratos feitos' },
  { id: 'custom', name: 'Outros' }, // escritos à mão, quando o nome não diz a que secção pertencem
];
// Ordem das secções em cada refeição
const SECTION_ORDER = {
  pa: ['pao', 'lact', 'fruta', 'sup', 'snacks', 'carne', 'acomp', 'legumes', 'pratos', 'custom'],
  lanche: ['pao', 'lact', 'fruta', 'sup', 'snacks', 'carne', 'acomp', 'legumes', 'pratos', 'custom'],
  almoco: ['carne', 'acomp', 'legumes', 'pratos', 'fruta', 'pao', 'lact', 'snacks', 'sup', 'custom'],
  jantar: ['carne', 'acomp', 'legumes', 'pratos', 'fruta', 'pao', 'lact', 'snacks', 'sup', 'custom'],
};
export const FOODS = [
  // Carne e peixe
  { id: 'carne', cat: 'carne', name: 'Carne, frango ou peixe', portion: 'palma da mão', g: 35, meals: AJ },
  { id: 'frango', cat: 'carne', name: 'Frango', portion: 'palma da mão (~120 g)', g: 30, meals: AJ },
  { id: 'bife_peru', cat: 'carne', name: 'Bife de peru', portion: '1 bife', g: 25, meals: AJ },
  { id: 'porco', cat: 'carne', name: 'Carne de porco', portion: 'palma da mão (~120 g)', g: 28, meals: AJ },
  { id: 'vaca', cat: 'carne', name: 'Carne de vaca', portion: 'palma da mão (~120 g)', g: 28, meals: AJ },
  { id: 'carne_picada', cat: 'carne', name: 'Carne picada', portion: '1 porção (~120 g)', g: 24, meals: AJ },
  { id: 'hamburguer', cat: 'carne', name: 'Hambúrguer', portion: '1 hambúrguer (~100 g)', g: 18, meals: AJ },
  { id: 'salsichas', cat: 'carne', name: 'Salsichas', portion: '3 salsichas', g: 10, meals: AJ },
  { id: 'peixe', cat: 'carne', name: 'Peixe branco (pescada, dourada…)', portion: 'palma da mão (~120 g)', g: 22, meals: AJ },
  { id: 'salmao', cat: 'carne', name: 'Salmão', portion: '1 posta média (~150 g cru)', g: 30, meals: AJ },
  { id: 'salmao_peq', cat: 'carne', name: 'Salmão, posta pequena', portion: '1 posta pequena (~90 g cru)', g: 18, meals: AJ },
  { id: 'bacalhau', cat: 'carne', name: 'Bacalhau', portion: '1 posta (~120 g)', g: 25, meals: AJ },
  { id: 'carapau', cat: 'carne', name: 'Carapau', portion: '2 carapaus (~150 g)', g: 24, meals: AJ },
  { id: 'sardinhas', cat: 'carne', name: 'Sardinhas', portion: '1 lata ou 3 grelhadas', g: 20, meals: LAJ },
  { id: 'cavala', cat: 'carne', name: 'Cavala', portion: '1 lata', g: 16, meals: LAJ },
  { id: 'atum', cat: 'carne', name: 'Atum', portion: '1 lata escorrida', g: 20, meals: LAJ },
  { id: 'camarao', cat: 'carne', name: 'Camarão', portion: '1 porção (~100 g cozido, sem casca)', g: 20, meals: AJ },
  { id: 'polvo', cat: 'carne', name: 'Polvo', portion: '1 porção (~100 g cozido)', g: 30, meals: AJ },
  { id: 'lulas', cat: 'carne', name: 'Lulas', portion: '1 porção (~150 g)', g: 24, meals: AJ },
  // Ovos e lacticínios
  { id: 'ovo', cat: 'lact', name: 'Ovo', portion: '1 ovo', g: 6, meals: ALL },
  { id: 'claras', cat: 'lact', name: 'Claras de ovo', portion: '3 claras', g: 10, meals: ['pa', 'almoco', 'jantar'] },
  { id: 'leite', cat: 'lact', name: 'Leite', portion: '500 ml', g: 16, meals: PL },
  { id: 'leite_choc', cat: 'lact', name: 'Leite com chocolate', portion: '1 copo (250 ml)', g: 8, meals: PL },
  { id: 'iogurte', cat: 'lact', name: 'Iogurte natural', portion: '1 iogurte (125 g)', g: 5, meals: PL },
  { id: 'iogurte_grego', cat: 'lact', name: 'Iogurte grego', portion: '1 iogurte (~120 g)', g: 8, meals: PL },
  { id: 'skyr', cat: 'lact', name: 'Skyr', portion: '1 copo', g: 16, meals: PL },
  { id: 'yopro', cat: 'lact', name: 'YoPro', portion: '1 unidade', g: 25, meals: PL },
  { id: 'kefir', cat: 'lact', name: 'Kefir', portion: '1 copo (250 ml)', g: 8, meals: PL },
  { id: 'queijo', cat: 'lact', name: 'Queijo', portion: '1 fatia', g: 5, meals: PL },
  { id: 'queijo_fresco', cat: 'lact', name: 'Queijo fresco', portion: '1 queijo pequeno (~80 g)', g: 9, meals: PL },
  { id: 'cottage', cat: 'lact', name: 'Queijo cottage', portion: '100 g', g: 11, meals: PL },
  { id: 'requeijao', cat: 'lact', name: 'Requeijão', portion: '100 g', g: 10, meals: PL },
  // Pão e cereais
  { id: 'pao', cat: 'pao', name: 'Pão', portion: '1 carcaça', g: 5, meals: ALL },
  { id: 'pao_forma', cat: 'pao', name: 'Pão de forma', portion: '2 fatias', g: 5, meals: PL },
  { id: 'pao_queijo', cat: 'pao', name: 'Pão com queijo', portion: '1 carcaça com 2 fatias', g: 15, meals: PL },
  { id: 'pao_fiambre', cat: 'pao', name: 'Pão com fiambre de peru', portion: '1 carcaça com 2 fatias', g: 10, meals: PL },
  { id: 'pao_fiambre_normal', cat: 'pao', name: 'Pão com fiambre', portion: '1 carcaça com 2 fatias', g: 10, meals: PL },
  { id: 'tosta_mista', cat: 'pao', name: 'Tosta mista', portion: '1 tosta (queijo e fiambre)', g: 15, meals: PL },
  { id: 'fiambre', cat: 'pao', name: 'Fiambre', portion: '2 fatias', g: 5, meals: PL },
  { id: 'fiambre_peru', cat: 'pao', name: 'Fiambre de peru', portion: '4 fatias', g: 10, meals: PL },
  { id: 'torrada', cat: 'pao', name: 'Torrada', portion: '1 torrada', g: 3, meals: PL },
  { id: 'tostas', cat: 'pao', name: 'Tostas', portion: '4 tostas', g: 3, meals: PL },
  { id: 'wrap', cat: 'pao', name: 'Wrap (tortilha)', portion: '1 tortilha', g: 5, meals: ALL },
  { id: 'croissant', cat: 'pao', name: 'Croissant', portion: '1 croissant', g: 5, meals: PL },
  { id: 'panquecas', cat: 'pao', name: 'Panquecas', portion: '3 panquecas', g: 8, meals: PL },
  { id: 'aveia', cat: 'pao', name: 'Aveia instantânea', portion: '45 g', g: 6, meals: PL },
  { id: 'cereais', cat: 'pao', name: 'Cereais', portion: '1 taça (40 g)', g: 3, meals: PL },
  { id: 'granola', cat: 'pao', name: 'Granola', portion: '1 taça (40 g)', g: 4, meals: PL },
  { id: 'bolachas', cat: 'pao', name: 'Bolachas Maria', portion: '5 bolachas', g: 2, meals: PL },
  // Arroz, massa e batata
  { id: 'arroz', cat: 'acomp', name: 'Arroz', portion: '1 prato', g: 4, meals: AJ },
  { id: 'massa', cat: 'acomp', name: 'Massa', portion: '1 prato', g: 7, meals: AJ },
  { id: 'batata', cat: 'acomp', name: 'Batata', portion: '1 prato', g: 3, meals: AJ },
  { id: 'batata_doce', cat: 'acomp', name: 'Batata-doce', portion: '1 batata média', g: 2, meals: AJ },
  { id: 'pure', cat: 'acomp', name: 'Puré de batata', portion: '1 prato', g: 4, meals: AJ },
  { id: 'batatas_fritas', cat: 'acomp', name: 'Batatas fritas', portion: '1 dose', g: 4, meals: AJ },
  { id: 'cuscuz', cat: 'acomp', name: 'Cuscuz', portion: '1 prato', g: 6, meals: AJ },
  { id: 'quinoa', cat: 'acomp', name: 'Quinoa', portion: '1 prato (~150 g cozida)', g: 6, meals: AJ },
  { id: 'leguminosas', cat: 'acomp', name: 'Feijão, grão ou lentilhas', portion: '1 concha (~150 g cozido)', g: 10, meals: AJ },
  // Legumes e sopa
  { id: 'sopa', cat: 'legumes', name: 'Sopa de legumes', portion: '1 prato', g: 3, meals: AJ },
  { id: 'salada', cat: 'legumes', name: 'Salada', portion: '1 prato', g: 1, meals: AJ },
  { id: 'brocolos', cat: 'legumes', name: 'Brócolos', portion: '1 porção', g: 3, meals: AJ },
  { id: 'espinafres', cat: 'legumes', name: 'Espinafres', portion: '1 porção', g: 3, meals: AJ },
  { id: 'feijao_verde', cat: 'legumes', name: 'Feijão-verde', portion: '1 porção', g: 2, meals: AJ },
  { id: 'ervilhas', cat: 'legumes', name: 'Ervilhas', portion: '1 porção (~80 g)', g: 5, meals: AJ },
  { id: 'cenoura', cat: 'legumes', name: 'Cenoura', portion: '1 porção', g: 1, meals: AJ },
  { id: 'cogumelos', cat: 'legumes', name: 'Cogumelos', portion: '1 porção', g: 3, meals: AJ },
  { id: 'tomate', cat: 'legumes', name: 'Tomate', portion: '1 tomate', g: 1, meals: AJ },
  { id: 'legumes_salteados', cat: 'legumes', name: 'Legumes salteados', portion: '1 porção', g: 3, meals: AJ },
  // Fruta
  { id: 'banana', cat: 'fruta', name: 'Banana', portion: '1 banana', g: 1, meals: ALL },
  { id: 'maca', cat: 'fruta', name: 'Maçã', portion: '1 maçã', g: 0.5, meals: ALL },
  { id: 'pera', cat: 'fruta', name: 'Pera', portion: '1 pera', g: 0.5, meals: ALL },
  { id: 'laranja', cat: 'fruta', name: 'Laranja', portion: '1 laranja', g: 1, meals: ALL },
  { id: 'tangerina', cat: 'fruta', name: 'Tangerina', portion: '1 tangerina', g: 0.5, meals: ALL },
  { id: 'kiwi', cat: 'fruta', name: 'Kiwi', portion: '1 kiwi', g: 1, meals: ALL },
  { id: 'uvas', cat: 'fruta', name: 'Uvas', portion: '1 cacho pequeno (~150 g)', g: 1, meals: ALL },
  { id: 'morangos', cat: 'fruta', name: 'Morangos', portion: '1 taça (~150 g)', g: 1, meals: ALL },
  { id: 'mirtilos', cat: 'fruta', name: 'Mirtilos', portion: '1 taça (~100 g)', g: 1, meals: ALL },
  { id: 'cerejas', cat: 'fruta', name: 'Cerejas', portion: '1 taça (~150 g)', g: 1.5, meals: ALL },
  { id: 'ananas', cat: 'fruta', name: 'Ananás', portion: '2 rodelas (~150 g)', g: 1, meals: ALL },
  { id: 'manga', cat: 'fruta', name: 'Manga', portion: '½ manga (~150 g)', g: 1, meals: ALL },
  { id: 'melao', cat: 'fruta', name: 'Melão', portion: '1 fatia (~200 g)', g: 1.5, meals: ALL },
  { id: 'melancia', cat: 'fruta', name: 'Melancia', portion: '1 fatia (~250 g)', g: 1.5, meals: ALL },
  { id: 'pessego', cat: 'fruta', name: 'Pêssego', portion: '1 pêssego', g: 1, meals: ALL },
  { id: 'salada_frutas', cat: 'fruta', name: 'Salada de frutas', portion: '1 taça (~200 g)', g: 1, meals: ALL },
  // Frutos secos e snacks
  { id: 'amendoas', cat: 'snacks', name: 'Amêndoas', portion: 'um punhado (30 g)', g: 6, meals: ALL },
  { id: 'cajus', cat: 'snacks', name: 'Cajus', portion: 'um punhado (30 g)', g: 5, meals: ALL },
  { id: 'nozes', cat: 'snacks', name: 'Nozes', portion: 'um punhado (30 g)', g: 4, meals: PL },
  { id: 'amendoins', cat: 'snacks', name: 'Amendoins', portion: 'um punhado (30 g)', g: 7, meals: ALL },
  { id: 'pistacios', cat: 'snacks', name: 'Pistácios', portion: 'um punhado (30 g)', g: 6, meals: PL },
  { id: 'sementes', cat: 'snacks', name: 'Sementes (abóbora, girassol)', portion: '1 colher (15 g)', g: 4, meals: PL },
  { id: 'manteiga_amendoim', cat: 'snacks', name: 'Manteiga de amendoim', portion: '1 colher (15 g)', g: 4, meals: PL },
  { id: 'mistura_frutos_secos', cat: 'snacks', name: 'Mistura de frutos secos', portion: 'um punhado (30 g)', g: 6, meals: ALL },
  { id: 'barra_proteina', cat: 'snacks', name: 'Barra de proteína', portion: '1 barra', g: 20, meals: PL },
  { id: 'chocolate_negro', cat: 'snacks', name: 'Chocolate negro', portion: '2 quadrados (20 g)', g: 2, meals: PL },
  // Suplementos
  { id: 'whey', cat: 'sup', name: 'Whey', portion: '1 dose', g: null, meals: PL },
  // Pratos feitos
  { id: 'bitoque', cat: 'pratos', name: 'Bitoque', portion: '1 prato (bife, ovo e batata)', g: 45, meals: AJ },
  { id: 'frango_churrasco', cat: 'pratos', name: 'Frango de churrasco', portion: '¼ de frango', g: 35, meals: AJ },
  { id: 'bolonhesa', cat: 'pratos', name: 'Esparguete à bolonhesa', portion: '1 prato', g: 30, meals: AJ },
  { id: 'lasanha', cat: 'pratos', name: 'Lasanha', portion: '1 prato', g: 25, meals: AJ },
  { id: 'hamburguer_pao', cat: 'pratos', name: 'Hambúrguer no pão', portion: '1 hambúrguer completo', g: 25, meals: AJ },
  { id: 'pizza', cat: 'pratos', name: 'Pizza', portion: '2 fatias', g: 20, meals: AJ },
  { id: 'sushi', cat: 'pratos', name: 'Sushi', portion: '10 peças', g: 20, meals: AJ },
  { id: 'francesinha', cat: 'pratos', name: 'Francesinha', portion: '1 francesinha', g: 50, meals: AJ },
];

// Compatibilidade com quem importava a lista antiga
export const PROTEIN_REF = FOODS.filter((f) => f.g !== null).map((f) => [`${f.name} (${f.portion})`, f.g]);

// Porções: − e + andam de meia em meia (mínimo ¼); também dá para escrever, por exemplo 0,75 ou 3
const QTY_MIN = 0.25;
const QTY_MAX = 20;
const FRAC = { 0.25: '¼', 0.5: '½', 0.75: '¾' };
const TOP_MEAL = 8; // "Mais usados" desta refeição
let mult = 1;
let pickMeal = null; // refeição escolhida no bloco da proteína; null = pela hora do dia
const openSecs = new Set(); // secções abertas (ficam abertas depois de juntar um alimento)

const r1 = (x) => Math.round(x * 10) / 10;
// 0,5 → ½, 1,5 → 1½, 2,25 → 2¼; o resto com vírgula (1,3)
export function multLabel(m) {
  const q = Number(m) || 0;
  const whole = Math.floor(q + 1e-9);
  const frac = Math.round((q - whole) * 100) / 100;
  if (!frac) return String(whole);
  return FRAC[frac] ? `${whole || ''}${FRAC[frac]}` : fmtNum(q);
}
const stepQty = (q, dir) => (dir > 0
  ? (q < 0.5 ? 0.5 : Math.min(QTY_MAX, Math.floor(q * 2 + 1e-9) / 2 + 0.5))
  : (q <= 0.5 ? QTY_MIN : Math.ceil(q * 2 - 1e-9) / 2 - 0.5));
const validQty = (v) => v !== null && v >= QTY_MIN - 1e-9 && v <= QTY_MAX;

// Controlo das porções: − [valor que se pode escrever] +
function qtyControl(q, scope) {
  return `<span class="qty-ctl" data-qty-ctl="${scope}">
    <button type="button" class="chip mult qty-step" data-qty-step="-1" aria-label="Menos meia porção">−</button>
    <input class="input num qty-input" data-qty-input inputmode="decimal" autocomplete="off" value="${fmtNum(q)}" aria-label="Porções">
    <button type="button" class="chip mult qty-step" data-qty-step="1" aria-label="Mais meia porção">+</button>
  </span>`;
}
export const mealName = (id) => (MEAL_SLOTS.find((m) => m.id === id) || { name: 'Sem refeição' }).name;

// Refeição pela hora: até às 11h pequeno-almoço, até 15h30 almoço, até 19h30 lanche, depois jantar.
// Não há ceia: o que se come à noite conta no jantar.
export function mealAt(d = new Date()) {
  const m = d.getHours() * 60 + d.getMinutes();
  if (m < 4 * 60) return 'jantar';
  if (m < 11 * 60) return 'pa';
  if (m < 15 * 60 + 30) return 'almoco';
  if (m < 19 * 60 + 30) return 'lanche';
  return 'jantar';
}

// Registos antigos marcados como ceia passam a contar no jantar
export const normMeal = (m) => (m === 'ceia' ? 'jantar' : m);

export function foodG(f) {
  return f.g === null ? (E.S().wheyProtein || 21) : f.g;
}

// O nome é que diz que alimento é: escrito à mão ou escolhido na lista, com o mesmo nome é o mesmo alimento (sem olhar a
// maiúsculas nem acentos). Um nome que não está na lista da app fica com o id "c:nome"
const nameKey = (t) => normTxt(t).trim().replace(/\s+/g, ' ');
let byName = null;
export function foodId(it) {
  if (it.food && !it.food.startsWith('c:')) return it.food;
  byName = byName || new Map(FOODS.map((f) => [nameKey(f.name), f.id]));
  const k = nameKey(it.name || (it.food || '').slice(2));
  return byName.get(k) || `c:${k}`;
}
// Secção de um alimento escrito à mão: a do alimento da lista que começa pela mesma palavra (Leite…, Pão…)
function guessCat(name) {
  const [first] = nameKey(name).split(' ');
  if (/^espar(g|reg)/.test(first)) return 'legumes';
  return FOODS.find((f) => nameKey(f.name).split(/[ ,]/)[0] === first)?.cat || 'custom';
}

// Catálogo + alimentos escritos à mão (com nome) já usados. Numa refeição, primeiro o que já comeste
// nessa refeição, depois o que costuma entrar nela; a seguir, o mais usado nos últimos 60 dias.
function catalog(meal = null, withRemoved = false) {
  return E.cachedAll(`catalog ${meal} ${withRemoved}`, () => buildCatalog(meal, withRemoved));
}

function buildCatalog(meal, withRemoved) {
  // Conta só os dias anteriores a hoje: assim a ordem não muda enquanto escolhes (os alimentos ficam parados no sítio)
  const today = todayISO();
  const from = addDays(today, -60);
  const count = new Map();
  const inMeal = new Map();
  const custom = new Map();
  for (const h of list('habits')) {
    for (const it of h.foods || []) {
      const id = foodId(it);
      if (h.date >= from && h.date < today) {
        count.set(id, (count.get(id) || 0) + 1);
        if (meal && normMeal(it.meal) === meal) inMeal.set(id, (inMeal.get(id) || 0) + 1);
      }
      if (id.startsWith('c:') && it.qty) {
        const prev = custom.get(id);
        if (!prev || (it.at || 0) > prev.at) custom.set(id, { id, cat: guessCat(it.name), name: it.name, portion: 'como da última vez', g: r1(it.g / it.qty), at: it.at || 0, meals: it.meal ? [normMeal(it.meal)] : [] });
      }
    }
  }
  const all = [...FOODS, ...[...custom.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt'))];
  const removed = withRemoved ? new Set() : removedFoods();
  return all
    .filter((f) => !removed.has(f.id))
    .map((f, i) => ({ ...f, uses: count.get(f.id) || 0, mealUses: inMeal.get(f.id) || 0, hint: meal && (f.meals || []).includes(meal) ? 1 : 0, i }))
    .sort((a, b) => b.mealUses - a.mealUses || b.hint - a.hint || b.uses - a.uses || a.i - b.i);
}

function foodChip(f, offMeal = false) {
  return `<button type="button" class="chip food-chip${offMeal ? ' off-meal' : ''}" data-food="${esc(f.id)}" data-name="${esc(normTxt(f.name))}" title="${esc(f.portion || '')}"${offMeal ? ' hidden' : ''}>${esc(f.name)} <span class="fg">${fmtNum(foodG(f))} g</span></button>`;
}

// Pesquisa sem maiúsculas nem acentos, e o plural também serve: "macas" encontra "Maçã"
const normTxt = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const wordHit = (name, w) => name.includes(w) || (w.length > 3 && /s$/.test(w) && [w.replace(/oes$/, 'ao'), w.replace(/es$/, ''), w.slice(0, -1)].some((x) => name.includes(x)));

// Mostra só os alimentos que batem com a pesquisa; sem pesquisa, volta às secções desta refeição
function applySearch(pick) {
  const inp = pick.querySelector('[data-food-search]');
  const q = normTxt(inp ? inp.value.trim() : '');
  pick.classList.toggle('searching', !!q);
  let hits = 0;
  for (const sec of pick.querySelectorAll('.food-sec')) {
    let any = false;
    for (const c of sec.querySelectorAll('.food-chip')) {
      const show = q ? q.split(/\s+/).every((w) => wordHit(c.dataset.name, w)) : !c.classList.contains('off-meal');
      c.hidden = !show;
      if (show) any = true;
      if (q && show) hits++;
    }
    sec.hidden = !any;
    sec.open = q ? any : openSecs.has(sec.dataset.sec);
  }
  const top = pick.querySelector('.food-top');
  if (top) top.hidden = !!q;
  const none = pick.querySelector('.food-none');
  if (none) none.hidden = !q || hits > 0;
  // Sem resultados: o nome passa para "Outro alimento", para o juntares logo
  const what = pick.querySelector('[data-form="food-add"] [name="what"]');
  if (what && q && !hits && !what.dataset.touched) what.value = inp.value.trim();
}

// O mesmo alimento registado mais do que uma vez na mesma refeição aparece uma só vez, com as porções somadas (×2).
// Os registos continuam separados nos dados; mudar as porções ou tirar vale para todos os do grupo
const foodKey = (it) => `${normMeal(it.meal) || 'none'} ${foodId(it)}`;
export function groupFoods(items) {
  const groups = new Map();
  for (const it of items) groups.set(foodKey(it), [...(groups.get(foodKey(it)) || []), it]);
  return [...groups.values()].map(joinFood);
}
function joinFood(its) {
  if (its.length === 1) return its[0];
  const base = its.find((x) => !String(x.food).startsWith('c:')) || its[0];
  const option = its.find((x) => x.option)?.option;
  return { ...base, ...(option ? { option } : {}), qty: Math.round(its.reduce((a, x) => a + (x.qty || 1), 0) * 100) / 100, g: r1(its.reduce((a, x) => a + (x.g || 0), 0)) };
}
// Todos os registos do grupo a que pertence o registo id
function sameFood(h, id) {
  const it = (h.foods || []).find((x) => x.id === id);
  return it ? h.foods.filter((x) => foodKey(x) === foodKey(it)) : [];
}
const byTime = (l) => l.sort((a, b) => (a.at || 0) - (b.at || 0));
const times = (q) => (q && q !== 1 ? ` ×${multLabel(q)}` : '');

// Alimento registado: carregar no nome muda as porções; o × tira-o
export function entryChip(it) {
  return `<span class="eaten-item"><button type="button" class="eaten-edit" data-food-edit="${esc(it.id)}" title="Mudar as porções" aria-label="Mudar as porções de ${esc(it.name)}">${esc(it.name)}${times(it.qty) ? ` <strong>${times(it.qty).trim()}</strong>` : ''} <span class="fg">${fmtNum(it.g)} g</span></button><button type="button" class="eaten-del" data-food-del="${esc(it.id)}" aria-label="Tirar ${esc(it.name)}">×</button></span>`;
}

export function mealTotals(h) {
  const out = {};
  for (const it of h.foods || []) {
    const k = normMeal(it.meal) || 'none';
    out[k] = r1((out[k] || 0) + (it.g || 0));
  }
  return out;
}

// Escolha de alimentos. meal fixa (painel das refeições) ou escolhida aqui (bloco da proteína).
// Em cima, os mais usados nesta refeição; depois as secções (fechadas, com o número de alimentos) e a pesquisa,
// que procura em todos os alimentos, mesmo os que não costumam entrar nesta refeição.
export function foodPicker(meal = null) {
  const cur = meal || pickMeal || mealAt();
  const foods = catalog(cur);
  const inMeal = (f) => f.hint || f.mealUses > 0;
  const top = foods.filter((f) => f.mealUses > 0).slice(0, TOP_MEAL);
  const order = SECTION_ORDER[cur] || SECTION_ORDER.almoco;
  const secs = order.map((id) => {
    const sec = FOOD_SECTIONS.find((x) => x.id === id);
    const items = foods.filter((f) => (f.cat || 'custom') === id);
    const n = items.filter(inMeal).length;
    return { ...sec, items, n };
  }).filter((x) => x.items.length);
  return `<div class="food-pick" ${meal ? `data-meal-scope="${meal}"` : ''}>
    ${meal ? '' : `<div class="mult-row" role="group" aria-label="Refeição">
      <span class="muted small">Refeição</span>
      ${MEAL_SLOTS.map((m) => `<button type="button" class="chip mult meal-pick ${m.id === cur ? 'on' : ''}" data-pick-meal="${m.id}" aria-pressed="${m.id === cur}">${esc(m.short)}</button>`).join('')}
    </div>`}
    <div class="mult-row" role="group" aria-label="Porções">
      <span class="muted small">Porções</span>
      ${qtyControl(mult, 'pick')}
      <span class="muted small">depois carrega no alimento</span>
    </div>
    <input type="search" class="input food-search" data-food-search placeholder="Procurar alimento (ex.: frango, morangos)" autocomplete="off" aria-label="Procurar alimento">
    ${top.length ? `<div class="food-top"><span class="muted small">Mais usados ${MEAL_AT[cur] || ''}</span><div class="chips">${top.map((f) => foodChip(f)).join('')}</div></div>` : ''}
    ${secs.map((x) => `<details class="food-sec" data-sec="${x.id}"${x.n ? '' : ' hidden'}${openSecs.has(x.id) && x.n ? ' open' : ''}>
      <summary>${esc(x.name)} <span class="muted small">${x.n}</span></summary>
      <div class="chips">${x.items.map((f) => foodChip(f, !inMeal(f))).join('')}</div>
    </details>`).join('')}
    <p class="muted small food-none" hidden>Nada encontrado. Junta-o em «Outro alimento», aqui em baixo.</p>
    <button type="button" class="link small food-manage" data-food-manage>Remover alimentos da lista${removedFoods().size ? ` (${removedFoods().size} ${removedFoods().size === 1 ? 'removido' : 'removidos'})` : ''}</button>
    <form class="prot-form" data-form="food-add">
      <input name="what" autocomplete="off" class="input prot-what" placeholder="Outro alimento" aria-label="Nome do alimento">
      <span class="with-unit"><input name="g" inputmode="decimal" autocomplete="off" class="input num" placeholder="10" aria-label="Gramas de proteína"><i>g</i></span>
      <button class="btn secondary small">Juntar</button>
    </form>
  </div>`;
}
const MEAL_AT = { pa: 'ao pequeno-almoço', almoco: 'ao almoço', lanche: 'ao lanche', jantar: 'ao jantar' };

// Lista do dia agrupada por refeição
function eatenByMeal(h) {
  const items = h.foods || [];
  if (!items.length) return '';
  const groups = [...MEAL_SLOTS.map((m) => m.id), 'none'];
  return `<div class="eaten">${groups.map((g) => {
    const its = items.filter((it) => (normMeal(it.meal) || 'none') === g);
    if (!its.length) return '';
    const sum = r1(its.reduce((a, it) => a + (it.g || 0), 0));
    return `<div class="eaten-group"><div class="eaten-head muted small">${esc(mealName(g))}: ${fmtNum(sum)} g</div><div class="chips">${groupFoods(its).map(entryChip).join('')}</div></div>`;
  }).join('')}</div>`;
}

function adjustForm() {
  return `<details class="prot-adjust" data-keep="prot-adjust"><summary>Acertar o total</summary>
    <form class="prot-form" data-form="prot">
      <span class="with-unit"><input name="g" inputmode="decimal" autocomplete="off" class="input num" placeholder="30" aria-label="Gramas de proteína"><i>g</i></span>
      <button class="btn secondary small" name="op" value="add">Somar</button>
      <button class="btn ghost small" name="op" value="sub">Tirar</button>
      <button class="btn ghost small" name="op" value="set">Definir total</button>
    </form>
  </details>`;
}

// compact: só o total e o resumo por refeição (o registo faz-se no painel das refeições)
export function proteinBlock(h, target, { compact = false } = {}) {
  const pct = Math.min(100, ((h.protein || 0) / target) * 100);
  const tot = mealTotals(h);
  const parts = MEAL_SLOTS.filter((m) => tot[m.id]).map((m) => `${m.name.toLowerCase()} ${fmtNum(tot[m.id])} g`);
  const listed = r1(Object.values(tot).reduce((a, x) => a + x, 0));
  const other = r1((h.protein || 0) - listed);
  if (other > 0.05 && (h.foods || []).length) parts.push(`sem alimento ${fmtNum(other)} g`);
  const summary = parts.length ? `<p class="muted small prot-sum">${esc(parts.join(', ').replace(/^./, (c) => c.toUpperCase()))}.</p>` : '';
  return `
    <div class="protein-line"><span class="num big2">${fmtNum(h.protein || 0)}</span><span class="muted"> de ${target} g</span></div>
    <div class="meter thin"><span style="width:${Math.max(1, pct)}%"></span></div>
    ${summary}
    ${compact ? '<button type="button" class="link small" data-goto-meals>Registar o que comeste, por refeição</button>' : `${foodPicker()}${eatenByMeal(h)}`}
    ${adjustForm()}`;
}

// Um só aviso de proteína de cada vez; o "Desfazer" desfaz exatamente a última ação
let closeLast = null;
function save(iso, patch, msg, undo) {
  const before = E.habitsFor(iso);
  put('habits', iso, { ...before, ...patch });
  rerender();
  if (closeLast) closeLast();
  closeLast = toast(msg, {
    timeout: 5000,
    action: {
      label: 'Desfazer',
      fn: () => {
        const h = E.habitsFor(iso);
        put('habits', iso, { ...h, ...(undo ? undo(h) : { protein: before.protein || 0 }) });
        rerender();
      },
    },
  });
}

function addFood(iso, f, qty, gOverride, meal) {
  const h = E.habitsFor(iso);
  const g = r1(gOverride ?? foodG(f) * qty);
  const entry = { id: uid(), food: f.id, name: f.name, portion: f.portion || null, qty, g, at: Date.now(), meal: meal || mealAt() };
  const total = r1(Math.max(0, (h.protein || 0) + g));
  const foods = [...(h.foods || []), entry];
  save(iso, { protein: total, foods },
    `${mealName(entry.meal)}: ${f.name}${times(joinFood(sameFood({ foods }, entry.id)).qty)}, +${fmtNum(g)} g. ${dayTxt(iso)}: ${fmtNum(total)} g`,
    (cur) => ({ protein: r1(Math.max(0, (cur.protein || 0) - g)), foods: (cur.foods || []).filter((x) => x.id !== entry.id) }));
}

// Regista vários alimentos de uma vez (por exemplo, a sugestão de uma refeição), com um só "Desfazer"
export function addFoods(iso, items, meta = {}, label = 'Refeição') {
  const h = E.habitsFor(iso);
  const at = Date.now();
  const entries = items.map(([fid, qty]) => {
    const f = FOODS.find((x) => x.id === fid);
    return f ? { id: uid(), food: f.id, name: f.name, portion: f.portion || null, qty, g: r1(foodG(f) * qty), at, ...meta } : null;
  }).filter(Boolean);
  if (!entries.length) return;
  const add = r1(entries.reduce((a, e) => a + e.g, 0));
  const total = r1((h.protein || 0) + add);
  const ids = new Set(entries.map((e) => e.id));
  save(iso, { protein: total, foods: [...(h.foods || []), ...entries] }, `${label}: +${fmtNum(add)} g. ${dayTxt(iso)}: ${fmtNum(total)} g`,
    (cur) => ({ protein: r1(Math.max(0, (cur.protein || 0) - add)), foods: (cur.foods || []).filter((x) => !ids.has(x.id)) }));
}

// Alimentos fora da lista: ficam em settings.deletedFoods (hiddenFoods é o nome antigo, dos que só se escondiam)
const removedFoods = () => new Set([...(E.S().deletedFoods || []), ...(E.S().hiddenFoods || [])].map((food) => foodId({ food })));
function setRemoved(id, on) {
  const S = E.S();
  const without = (l) => (l || []).filter((food) => foodId({ food }) !== id);
  setSettings({ deletedFoods: on ? [...without(S.deletedFoods), id] : without(S.deletedFoods), hiddenFoods: without(S.hiddenFoods) });
}

// Tirar alimentos da lista de opções, e voltar a pô-los. O que já está registado nos dias não muda
async function manageFoods() {
  const removed = removedFoods();
  const foods = [...catalog(null, true)].sort((a, b) => a.name.localeCompare(b.name, 'pt'));
  const btn = (off) => `<button type="button" class="btn ${off ? 'secondary' : 'ghost'} small" data-toggle-food>${off ? 'Voltar a pôr' : 'Remover'}</button>`;
  const row = (f) => `<div class="food-manage-row ${removed.has(f.id) ? 'off' : ''}" data-row="${esc(f.id)}" data-name="${esc(normTxt(f.name))}">
      <span>${esc(f.name)} <span class="muted small">${fmtNum(foodG(f))} g</span></span>
      ${btn(removed.has(f.id))}
    </div>`;
  const group = (title, l) => (l.length ? `<section><h3>${title}</h3>${l.map(row).join('')}</section>` : '');
  let changed = false;
  await modal({
    title: 'Remover alimentos da lista',
    cls: 'pick',
    autofocus: false,
    body: `<div class="pick-search"><input type="search" class="input" data-manage-search placeholder="Procurar alimento" autocomplete="off" aria-label="Procurar alimento"></div>
      <p class="muted small">Um alimento removido deixa de aparecer nas opções, em todos os dispositivos, até o voltares a pôr aqui. O que já registaste não muda.</p>
      ${group('Removidos', foods.filter((f) => removed.has(f.id)))}
      ${group('Na lista', foods.filter((f) => !removed.has(f.id)))}
      <p class="muted" data-manage-none hidden>Nenhum alimento com esse nome.</p>`,
    actions: [{ label: 'Fechar', value: null, kind: 'primary' }],
    onMount: (wrap) => {
      wrap.addEventListener('click', (e) => {
        const b = e.target.closest('[data-toggle-food]');
        if (!b) return;
        const r = b.closest('[data-row]');
        const off = !removedFoods().has(r.dataset.row);
        setRemoved(r.dataset.row, off);
        changed = true;
        r.classList.toggle('off', off);
        b.outerHTML = btn(off);
        r.querySelector('[data-toggle-food]').focus({ preventScroll: true });
      });
      wrap.querySelector('[data-manage-search]').addEventListener('input', (e) => {
        const words = normTxt(e.target.value.trim()).split(/\s+/).filter(Boolean);
        let hits = 0;
        wrap.querySelectorAll('.modal-body section').forEach((sec) => {
          let any = false;
          sec.querySelectorAll('[data-row]').forEach((r) => { r.hidden = !words.every((w) => wordHit(r.dataset.name, w)); if (!r.hidden) { any = true; hits++; } });
          sec.hidden = !any;
        });
        wrap.querySelector('[data-manage-none]').hidden = hits > 0;
      });
    },
  });
  if (changed) rerender();
}

function deleteEntry(iso, id) {
  const h = E.habitsFor(iso);
  const its = sameFood(h, id);
  if (!its.length) return;
  const it = joinFood(its);
  const total = r1(Math.max(0, (h.protein || 0) - (it.g || 0)));
  save(iso, { protein: total, foods: h.foods.filter((x) => !its.includes(x)) }, `Tirado: ${it.name}${times(it.qty)}. ${dayTxt(iso)}: ${fmtNum(total)} g`,
    (cur) => ({ protein: r1((cur.protein || 0) + (it.g || 0)), foods: byTime([...(cur.foods || []), ...its]) }));
}

// Mudar as porções de um alimento já registado; a proteína acompanha (mesma proteína por porção)
async function editEntry(iso, id) {
  const h = E.habitsFor(iso);
  const found = sameFood(h, id);
  if (!found.length) return;
  const it = joinFood(found);
  const q0 = it.qty || 1;
  const per = (it.g || 0) / q0;
  let q = q0;
  const gTxt = (qq) => `${fmtNum(r1(per * qq))} g de proteína`;
  const res = await modal({
    title: it.name,
    body: `<p class="muted small">${esc(mealName(normMeal(it.meal)))}. ${it.portion ? `1 porção: ${esc(it.portion)}, ` : ''}${fmtNum(r1(per))} g de proteína por porção.</p>
      <div class="mult-row qty-edit"><span class="muted small">Porções</span>${qtyControl(q, 'edit')}</div>
      <p class="qty-result num" data-qty-result>${gTxt(q)}</p>`,
    actions: [
      { label: 'Tirar', value: 'del', kind: 'ghost' },
      { label: 'Cancelar', value: null, kind: 'ghost' },
      { label: 'Guardar', value: 'save', kind: 'primary', fn: (wrap) => {
        const v = parseNum(wrap.querySelector('[data-qty-input]').value);
        if (!validQty(v)) { toast('Escreve as porções, por exemplo 1,5 (de 0,25 a 20).'); return false; }
        q = v;
        return true;
      } },
    ],
    autofocus: false,
    onMount: (wrap) => {
      const inp = wrap.querySelector('[data-qty-input]');
      const out = wrap.querySelector('[data-qty-result]');
      wrap.addEventListener('click', (e) => {
        const st = e.target.closest('[data-qty-step]');
        if (!st) return;
        e.preventDefault();
        q = stepQty(q, Number(st.dataset.qtyStep));
        inp.value = fmtNum(q);
        out.textContent = gTxt(q);
      });
      inp.addEventListener('input', () => {
        const v = parseNum(inp.value);
        if (validQty(v)) { q = v; out.textContent = gTxt(q); }
      });
    },
  });
  if (res === 'del') { deleteEntry(iso, id); return; }
  if (res !== 'save' || q === q0) return;
  const cur = E.habitsFor(iso);
  const its = sameFood(cur, id);
  if (!its.length) return;
  const entry = joinFood(its);
  const g = r1(per * q);
  const diff = r1(g - (entry.g || 0));
  const total = r1(Math.max(0, (cur.protein || 0) + diff));
  const updated = { ...entry, qty: q, g }; // o grupo passa a um só registo
  save(iso, { protein: total, foods: cur.foods.filter((x) => x.id === entry.id || !its.includes(x)).map((x) => (x.id === entry.id ? updated : x)) },
    `${entry.name}: ${multLabel(q)} ${q === 1 ? 'porção' : 'porções'}, ${fmtNum(g)} g. ${dayTxt(iso)}: ${fmtNum(total)} g`,
    (c) => ({ protein: r1(Math.max(0, (c.protein || 0) - diff)), foods: byTime([...(c.foods || []).filter((x) => x.id !== entry.id), ...its]) }));
}

function setRow(root, attr, value) {
  root.querySelectorAll(`[${attr}]`).forEach((b) => {
    const on = b.getAttribute(attr) === String(value);
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  });
}

// Mostra as porções escolhidas em todos os seletores (há um por refeição)
function syncQty(root) {
  root.querySelectorAll('[data-qty-ctl="pick"] [data-qty-input]').forEach((i) => {
    if (i !== document.activeElement || parseNum(i.value) !== mult) i.value = fmtNum(mult);
  });
}

// Dia do registo: o do painel onde se carregou (data-log-date), senão o dia indicado
const dayOfEl = (el, iso) => (el && el.closest('[data-log-date]') ? el.closest('[data-log-date]').dataset.logDate : iso);
const dayTxt = (iso) => (iso === todayISO() ? 'Hoje' : iso === addDays(todayISO(), -1) ? 'Ontem' : iso.slice(8, 10) + '/' + iso.slice(5, 7));

export function bindProtein(root, isoDefault) {
  root.addEventListener('click', (e) => {
    const iso = dayOfEl(e.target, isoDefault);
    const st = e.target.closest('[data-qty-ctl="pick"] [data-qty-step]');
    if (st) {
      e.preventDefault();
      mult = stepQty(mult, Number(st.dataset.qtyStep));
      syncQty(root);
      return;
    }
    const ed = e.target.closest('[data-food-edit]');
    if (ed) {
      e.preventDefault();
      editEntry(iso, ed.dataset.foodEdit);
      return;
    }
    if (e.target.closest('[data-food-manage]')) { e.preventDefault(); manageFoods(); return; }
    const pm = e.target.closest('[data-pick-meal]');
    if (pm) {
      e.preventDefault();
      pickMeal = pm.dataset.pickMeal;
      // Refaz a lista para a refeição escolhida (mais usados e secções mudam), sem perder o que já escreveste
      const fp = pm.closest('.food-pick');
      if (!fp) { setRow(root, 'data-pick-meal', pickMeal); return; }
      const keep = [...fp.querySelectorAll('input')].map((i) => [i.name || i.className, i.value, i.dataset.touched]);
      const tmp = document.createElement('div');
      tmp.innerHTML = foodPicker();
      const nfp = tmp.firstElementChild;
      fp.replaceWith(nfp);
      for (const [k, v, t] of keep) {
        const i = [...nfp.querySelectorAll('input')].find((x) => (x.name || x.className) === k);
        if (i && !i.hasAttribute('data-qty-input')) { i.value = v; if (t) i.dataset.touched = t; }
      }
      applySearch(nfp);
      return;
    }
    const fb = e.target.closest('[data-food]');
    if (fb) {
      e.preventDefault();
      const f = catalog().find((x) => x.id === fb.dataset.food);
      if (!f) return;
      const scope = fb.closest('[data-meal-scope]');
      const qty = mult;
      mult = 1;
      addFood(iso, f, qty, undefined, scope ? scope.dataset.mealScope : pickMeal || mealAt());
      return;
    }
    const del = e.target.closest('[data-food-del]');
    if (del) {
      e.preventDefault();
      deleteEntry(iso, del.dataset.foodDel);
      return;
    }
    const b = e.target.closest('[data-prot]');
    if (b) {
      e.preventDefault();
      const h = E.habitsFor(iso);
      const total = r1((h.protein || 0) + Number(b.dataset.prot));
      save(iso, { protein: total }, `Proteína (${dayTxt(iso).toLowerCase()}): ${fmtNum(total)} g`);
    }
  });
  // Pesquisa de alimentos
  root.addEventListener('input', (e) => {
    const si = e.target.closest('[data-food-search]');
    if (si) { applySearch(si.closest('.food-pick')); return; }
    const w = e.target.closest('[data-form="food-add"] [name="what"]');
    if (w) w.dataset.touched = w.value ? '1' : '';
  });
  // Lembrar as secções abertas (o evento toggle não sobe, por isso apanha-se na descida)
  root.addEventListener('toggle', (e) => {
    const sec = e.target.closest && e.target.closest('.food-sec');
    if (!sec || sec.closest('.food-pick.searching')) return;
    if (sec.open) openSecs.add(sec.dataset.sec); else openSecs.delete(sec.dataset.sec);
  }, true);
  // Porções escritas à mão no seletor
  root.addEventListener('input', (e) => {
    const inp = e.target.closest('[data-qty-ctl="pick"] [data-qty-input]');
    if (!inp) return;
    const v = parseNum(inp.value);
    if (validQty(v)) mult = v;
  });
  root.addEventListener('change', (e) => {
    if (e.target.closest('[data-qty-ctl="pick"] [data-qty-input]')) syncQty(root);
  });
  root.addEventListener('submit', (e) => {
    const iso = dayOfEl(e.target, isoDefault);
    const fa = e.target.closest('[data-form="food-add"]');
    if (fa) {
      e.preventDefault();
      const name = fa.what.value.trim();
      // Um nome que já existe é esse alimento; sem gramas escritos, valem os dele
      const food = catalog(null, true).find((x) => x.id === foodId({ name })) || { id: foodId({ name }), name, portion: null };
      const g = !fa.g.value.trim() && food.g !== undefined ? foodG(food) : parseNum(fa.g.value);
      if (!name) { toast('Escreve o nome do alimento.'); fa.what.focus(); return; }
      if (g === null || g < 0 || g > 300) { toast('Escreve os gramas de proteína (0 se não tiver), por exemplo 10.'); fa.g.focus(); return; }
      const scope = fa.closest('[data-meal-scope]');
      if (removedFoods().has(food.id)) setRemoved(food.id, false); // escrever o nome de um alimento removido volta a pô-lo na lista
      addFood(iso, food, 1, g, scope ? scope.dataset.mealScope : pickMeal || mealAt());
      return;
    }
    const f = e.target.closest('[data-form="prot"]');
    if (!f) return;
    e.preventDefault();
    const g = parseNum(f.g.value);
    if (g === null || g < 0 || g > 500) { toast('Escreve os gramas de proteína, por exemplo 30.'); return; }
    const op = (e.submitter && e.submitter.value) || 'add';
    const cur = E.habitsFor(iso).protein || 0;
    const total = r1(Math.max(0, op === 'set' ? g : op === 'sub' ? cur - g : cur + g));
    save(iso, { protein: total }, `Proteína (${dayTxt(iso).toLowerCase()}): ${fmtNum(total)} g`);
  });
}
