import assert from 'node:assert/strict';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import test from 'node:test';
import { createHistoryStore } from '../src/history.js';
import { isolatedServer } from './helpers/isolated-server.js';

async function fixture(t) {
  const { dataFile } = await isolatedServer(t);
  const file = dataFile('history.json');
  return { file, dataFile, ...createHistoryStore(file) };
}

test('conserva hasta 5000 asignaciones y pagina desde la más reciente', async t => {
  const { file, listHistory, appendHistory } = await fixture(t);
  assert.deepEqual(await listHistory(), { entries: [], total: 0 });
  await writeFile(file, JSON.stringify(Array.from({ length: 5000 }, (_, id) => ({ id }))));
  await appendHistory({ id: 5000 });
  assert.deepEqual(await listHistory({ limit: '2' }), { entries: [{ id: 5000 }, { id: 0 }], total: 5000 });
  assert.deepEqual(await listHistory({ offset: '4999' }), { entries: [{ id: 4998 }], total: 5000 });
  assert.equal((await listHistory({ limit: 200 })).entries.length, 200);
  for (const limit of [0, 201, 'abc', '1.2', '']) {
    assert.deepEqual(await listHistory({ limit, offset: -1 }), await listHistory());
    assert.equal((await listHistory({ limit })).entries.length, 50);
  }
});

test('busca todas las palabras entre campos y pagina después de filtrar', async t => {
  const { listHistory, appendHistory } = await fixture(t);
  const entry = { orderCode: 'P12', createdBy: 'Iván', ofs: [
    { of: 'OF7', description: 'Técnica', materials: [{ code: 'M8', description: 'Paño' }] }
  ] };
  await appendHistory(entry);
  await appendHistory({ ofs: [{ description: 'Técnica' }] });
  await appendHistory({});
  assert.deepEqual(await listHistory({ q: 'pano  M8 tecnica of7 IVAN p12' }), { entries: [entry], total: 1 });
  assert.deepEqual(await listHistory({ q: 'tecnica', offset: '1', limit: '1' }), { entries: [entry], total: 2 });
  assert.deepEqual(await listHistory({ q: 'ivan otra' }), { entries: [], total: 0 });
});

test('propaga el error de lectura y nunca sobrescribe un historial corrupto', async t => {
  const { file, listHistory, appendHistory } = await fixture(t);
  const log = t.mock.method(console, 'error', () => {});
  await listHistory();
  for (const raw of ['[', '{}']) {
    await writeFile(file, raw);
    await assert.rejects(listHistory());
    await appendHistory({ id: 1 });
    assert.equal(await readFile(file, 'utf8'), raw);
  }
  assert.equal(log.mock.callCount(), 2);
});

test('las escrituras simultáneas conservan todas las entradas y cinco copias', async t => {
  const { dataFile, listHistory, appendHistory } = await fixture(t);
  const entries = Array.from({ length: 10 }, (_, id) => ({ id }));
  await Promise.all(entries.map(appendHistory));
  assert.deepEqual(await listHistory(), { entries: entries.reverse(), total: 10 });
  assert.equal((await readdir(dataFile('backups'))).length, 5);
});

test('encuentra una asignación escrita como se lee en la tarjeta', async t => {
  const { listHistory, appendHistory } = await fixture(t);
  await appendHistory({ id: 'a', orderCode: '', ofs: [{ of: '0234055', materials: [] }] });
  await appendHistory({ id: 'b', orderCode: 'AR2606006', ofs: [{ of: '0234999', materials: [] }] });
  assert.deepEqual((await listHistory({ q: 'OF 0234055' })).entries.map(entry => entry.id), ['a']);
  assert.deepEqual((await listHistory({ q: 'pedido ar2606006' })).entries.map(entry => entry.id), ['b']);
});
