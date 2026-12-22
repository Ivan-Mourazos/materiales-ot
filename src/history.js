import { fileURLToPath } from 'node:url';
import { readJsonArray, writeJsonArray } from './jsonStore.js';

const maxEntries = 5000;
const normalize = value => String(value ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toUpperCase();

function matches(entry, words) {
  // «Pedido» y «OF» también cuentan: se busca tal como se lee en la tarjeta («OF 0234055»).
  const fields = [entry?.orderCode ? `Pedido ${entry.orderCode}` : '', entry?.createdBy];
  for (const block of entry?.ofs ?? []) {
    fields.push(`OF ${block?.of ?? ''}`, block?.description);
    for (const material of block?.materials ?? []) {
      fields.push(material?.code, material?.description);
    }
  }
  const text = normalize(fields.join(' '));
  return words.every(word => text.includes(word));
}

function integer(value, min, max, fallback) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return fallback;
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= min && n <= max ? n : fallback;
}

export function createHistoryStore(file) {
  // También se encolan las lecturas porque pueden crear el archivo inicial.
  let queue = Promise.resolve();
  function enqueue(task) {
    const run = queue.then(task);
    queue = run.catch(() => {});
    return run;
  }

  async function listHistory({ q = '', limit = 50, offset = 0 } = {}) {
    const entries = await enqueue(() => readJsonArray(file));
    const words = normalize(q).split(/\s+/).filter(Boolean);
    const results = words.length ? entries.filter(entry => matches(entry, words)) : entries;
    const start = integer(offset, 0, Number.MAX_SAFE_INTEGER, 0);
    const size = integer(limit, 1, 200, 50);
    return { entries: results.slice(start, start + size), total: results.length };
  }

  function appendHistory(entry) {
    return enqueue(async () => {
      const entries = await readJsonArray(file);
      entries.unshift(entry);
      await writeJsonArray(file, entries.slice(0, maxEntries), { keep: 5 });
    }).catch(error => {
      console.error('No se pudo guardar el historial de reservas:', error);
    });
  }

  return { listHistory, appendHistory };
}

export const { listHistory, appendHistory } = createHistoryStore(
  fileURLToPath(new URL('../data/history.json', import.meta.url))
);
