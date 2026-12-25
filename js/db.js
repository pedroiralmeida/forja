// Dados guardados neste dispositivo, na IndexedDB (a base de dados do browser).
//
// Até à 1.49, cada toque gravava os dados todos de uma vez no localStorage. Ficava mais lento a cada treino, deixava de
// caber ao fim de cerca de 5 milhões de caracteres e, depois de muitas gravações seguidas, o Chrome adiava a escrita no
// disco. Agora há duas tabelas:
//   resumo: uma entrada por coleção, com os registos todos. É o que se lê ao abrir a app (depressa).
//   diario: uma entrada por registo alterado desde o último resumo. É o que se grava em cada toque (quase nada).
// Ao abrir, o diário junta-se ao resumo com a regra de sempre (ganha o updatedAt mais recente). Por isso, uma gravação
// interrompida a meio não estraga nada: no pior caso, há mais diário para ler.
//
// Este ficheiro não importa nada, para começar a ler os dados enquanto o resto da app ainda está a carregar.

const NAME = 'forja';
const META = '#'; // entrada do resumo que diz de que geração ele é (muda de cada vez que é refeito)

let db = null;
let gen = null; // geração do resumo que este separador leu ou escreveu por último

const req = (q) => new Promise((resolve, reject) => {
  q.onsuccess = () => resolve(q.result);
  q.onerror = () => reject(q.error);
});
const finished = (tx) => new Promise((resolve, reject) => {
  tx.oncomplete = () => resolve();
  tx.onabort = tx.onerror = () => reject(tx.error || new Error('Gravação interrompida'));
});

let opening = null;
const open = () => (opening ||= connect().finally(() => { opening = null; }));

function connect() {
  return new Promise((resolve, reject) => {
    const q = indexedDB.open(NAME, 1);
    q.onupgradeneeded = () => {
      q.result.createObjectStore('resumo');
      q.result.createObjectStore('diario');
    };
    q.onerror = () => reject(q.error);
    q.onsuccess = () => {
      db = q.result;
      db.onversionchange = () => { db.close(); db = null; };
      db.onclose = () => { db = null; }; // o browser fechou a base (por exemplo, ao limpar dados do site)
      resolve(db);
    };
  });
}

// Abre uma transação. Se o browser tiver fechado a base entretanto (acontece com a app muito tempo parada), abre-a de novo
async function begin(stores, mode) {
  const opts = { durability: 'relaxed' }; // não espera pelo disco físico; ver writeLog
  if (!db) await open();
  try {
    return db.transaction(stores, mode, opts);
  } catch (e) {
    await open();
    return db.transaction(stores, mode, opts);
  }
}

function unpack(keys, values) {
  const cols = {};
  keys.forEach((k, i) => { if (k !== META) cols[k] = values[i]; });
  return cols;
}

// Tudo o que está guardado: { cols: { coleção: registos }, log: [[coleção, chave, registo], …] }.
async function readAll() {
  const tx = await begin(['resumo', 'diario'], 'readonly');
  const base = tx.objectStore('resumo');
  const [keys, values, log] = await Promise.all([req(base.getAllKeys()), req(base.getAll()), req(tx.objectStore('diario').getAll())]);
  gen = values[keys.indexOf(META)]?.gen ?? null;
  return { cols: unpack(keys, values), log, empty: gen === null && !log.length };
}

// A leitura começa já aqui. Se falhar, tenta outra vez passado um bocadinho. Sem IndexedDB (ou com ela mesmo avariada) dá
// null, e a app usa o localStorage como dantes.
export const stored = readAll()
  .catch(async (e) => {
    if (!globalThis.indexedDB) throw e;
    await new Promise((r) => setTimeout(r, 400));
    return readAll();
  })
  .catch((e) => {
    console.warn('IndexedDB indisponível', e);
    return null;
  });

// Grava só os registos indicados. Quando isto acaba, o sistema já ficou com os dados, mesmo que ainda não estejam no disco
// físico, por isso sobrevivem se o Android matar a app a seguir.
export async function writeLog(entries) {
  const tx = await begin('diario', 'readwrite');
  const log = tx.objectStore('diario');
  for (const e of entries) log.put(e, `${e[0]}/${e[1]}`);
  const end = finished(tx);
  tx.commit?.();
  return end;
}

// Refaz o resumo e esvazia o diário, tudo na mesma transação (ou fica tudo, ou não fica nada).
// absorb junta ao que está em memória o que outro separador tenha gravado entretanto; state() dá as coleções.
// Só reescreve as coleções com alterações no diário, a não ser que se peçam todas (all).
export async function compact(state, absorb, all = false) {
  const tx = await begin(['resumo', 'diario'], 'readwrite');
  const end = finished(tx);
  end.catch(() => {});
  const base = tx.objectStore('resumo');
  const log = tx.objectStore('diario');
  const meta = await req(base.get(META));
  const entries = await req(log.getAll());
  const mine = meta && gen !== null && meta.gen === gen;
  if (meta && !mine) {
    // Outro separador refez o resumo: pode ter registos que este ainda não viu
    const [keys, values] = await Promise.all([req(base.getAllKeys()), req(base.getAll())]);
    absorb(unpack(keys, values));
  }
  for (const [c, k, r] of entries) absorb(c === 'settings' ? { settings: r } : { [c]: { [k]: r } });
  const cols = state();
  const changed = mine && !all ? new Set(entries.map((e) => e[0])) : null;
  for (const c of Object.keys(cols)) if (!changed || changed.has(c)) base.put(cols[c], c);
  const next = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  base.put({ gen: next, at: Date.now() }, META);
  log.clear();
  await end;
  gen = next;
}

export async function clearAll() {
  const tx = await begin(['resumo', 'diario'], 'readwrite');
  tx.objectStore('resumo').clear();
  tx.objectStore('diario').clear();
  gen = null;
  return finished(tx);
}
