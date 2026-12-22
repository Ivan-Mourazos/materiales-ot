import assert from 'node:assert/strict';
import test from 'node:test';
import { createArticleIndex, isSecondary, secondaryFamilies } from '../src/articleIndex.js';

const row = (code, extra = {}) => ({ idArticle: code, code, family: 'Telas', description: 'Lona', ...extra });
const lot = (idArticle, series, quantity = 1, warehouseCode = 'A') =>
  ({ idArticle, series, quantity, warehouseCode, warehouse: 'Nave ' + warehouseCode });
const codes = articles => articles.map(article => article.code);
const indexOfRows = (rows, stock = []) => createArticleIndex({
  loadArticles: async () => rows, loadStock: async () => stock
});

const settleUsage = () => new Promise(resolve => setImmediate(resolve));

test('solo el catálogo sin texto prioriza uso, con desempate por código y bloqueados y bajas al final', async () => {
  const rows = [row('B'), row('A', { family: 'Zinc' }), row('C'), row('D', { blockedPurchase: true }),
    row('E', { inactiveDate: new Date(0) })];
  const index = createArticleIndex({
    loadArticles: async () => rows, loadStock: async () => [],
    loadUsage: async () => [{ code: 'C', uses: 3 }, { code: 'D', uses: 5 }, { code: 'E', uses: 6 }]
  });
  await index.warm();
  await settleUsage();
  assert.deepEqual(codes((await index.list()).articles), ['C', 'A', 'B', 'D', 'E']);
  assert.deepEqual(codes((await index.list({ family: 'telas' })).articles), ['C', 'B', 'D', 'E']);
  const baseline = indexOfRows(rows);
  const options = { query: 'lona' };
  assert.deepEqual(await index.list(options), await baseline.list(options));
  assert.deepEqual(await index.search(options), await baseline.search(options));
  assert.deepEqual(await index.search(), await baseline.search());
});

test('el uso pendiente o fallido no bloquea y se reintenta tras cinco minutos', async () => {
  let time = 0;
  let calls = 0;
  let fail;
  const index = createArticleIndex({
    now: () => time, loadArticles: async () => [row('A'), row('B')], loadStock: async () => [],
    loadUsage: async () => {
      if (++calls === 1) return new Promise((_, reject) => { fail = reject; });
      return [{ code: 'B', uses: 2 }];
    }
  });
  await index.warm();
  assert.equal(calls, 1);
  assert.deepEqual(codes(await index.search()), ['A', 'B']);
  assert.deepEqual(codes((await index.list()).articles), ['A', 'B']);
  fail(new Error('uso'));
  await settleUsage();
  time = 299999;
  assert.deepEqual(codes((await index.list()).articles), ['A', 'B']);
  assert.equal(calls, 1);
  time++;
  await index.list();
  await settleUsage();
  assert.deepEqual(codes((await index.list()).articles), ['B', 'A']);
  assert.equal(calls, 2);
});

test('recalcula al cambiar el maestro y vuelve a cargar uso a las 12 horas', async () => {
  let time = 0;
  let calls = 0;
  const index = createArticleIndex({
    now: () => time, loadArticles: async () => time ? [row('A'), row('B'), row('C')] : [row('A'), row('B')],
    loadStock: async () => [],
    loadUsage: async () => [{ code: ++calls === 1 ? 'B' : 'C', uses: 2 }]
  });
  await index.list();
  await settleUsage();
  time = 12 * 3600000 - 1;
  assert.deepEqual(codes((await index.list()).articles), ['B', 'A', 'C']);
  assert.equal(calls, 1);
  time++;
  await index.list();
  await settleUsage();
  assert.deepEqual(codes((await index.list()).articles), ['C', 'A', 'B']);
  assert.equal(calls, 2);
});

test('acentos, ñ, tokens desordenados, literales y primera fila de cada artículo', async () => {
  const index = indexOfRows([
    row('Á_1', { description: 'Paño 5% [ANCHO 150]', productionSection: 'Confección',
      normaUne: 'UNE999', productLine: 'Técnica', subfamily: 'Azul', hasImage: 1 }),
    row('Á_1', { description: 'Duplicado' }), row('AB1')
  ]);
  for (const query of ['pano', 'a_1', '_', '%', '[', 'confeccion', 'azul/une999 tecnica:paño-telas']) {
    assert.deepEqual(codes(await index.search({ query })), ['Á_1']);
  }
  assert.deepEqual(await index.search({ query: 'duplicado' }), []);
  const [article] = await index.search({ query: '5%' });
  assert.equal(article.detectedWidth, 150);
  assert.equal(article.hasImage, true);
  assert.equal(article.blockedPurchase, false);
  assert.equal('stocks' in article, false);
  article.description = 'cambio';
  assert.match((await index.search({ query: '5%' }))[0].description, /Paño/);
});

test('ABHIERRO, prefijos, materiales habituales y bajas', async () => {
  const family = 'SUMINISTRO (VENTAS)';
  assert.ok(secondaryFamilies.includes('OFICINA'));
  assert.ok(isSecondary(family));
  assert.ok(isSecondary(' '));
  assert.equal(isSecondary(family, 'Duraskin blanco'), false);
  const index = indexOfRows([
    row('ABHIERRO', { family, description: 'Hierro' }), row('ABHIERRO2', { family }),
    row('A', { description: 'ABHIERRO', family: 'Oficina' }),
    row('Z', { description: 'ABHIERRO' }), row('B', { description: 'Otro ABHIERRO' }),
    row('ABHIERRO1', { inactiveDate: new Date(0) })
  ]);
  const query = 'abhierro';
  assert.deepEqual(codes(await index.search({ query })), ['ABHIERRO', 'ABHIERRO2', 'Z', 'B', 'A', 'ABHIERRO1']);
  assert.deepEqual(codes(await index.search({ query: 'abhierro1' })), ['ABHIERRO1']);
  assert.deepEqual(codes((await index.list({ query })).articles),
    ['ABHIERRO', 'ABHIERRO2', 'ABHIERRO1', 'B', 'Z', 'A']);
  const other = indexOfRows([row('X', { description: 'rojo azul' }), row('AZUL-ROJO'),
    row('A', { description: 'Otro rojo azul' }),
    row('ROJO AZUL', { inactiveDate: new Date(0) })]);
  assert.deepEqual(codes(await other.search({ query: 'rojo azul' })), ['ROJO AZUL', 'X', 'AZUL-ROJO', 'A']);
  assert.deepEqual(codes((await other.list({ query: 'rojo azul' })).articles), ['ROJO AZUL', 'A', 'AZUL-ROJO', 'X']);
});

test('facetas cruzadas, filtros, bloqueos, límites y bajas evaluadas al consultar', async () => {
  let time = 0;
  const rows = [
    row('A', { subfamily: 'Lisa', unitCode: 'M', productionSection: 'Corte', blockedPurchase: 1 }),
    row('B', { subfamily: 'Lisa', family: 'Áridos', unitCode: 'KG' }),
    row('C', { subfamily: 'Rayas', inactiveDate: new Date(5) }),
    row('D', { subfamily: 'Verde', blockedManufacturing: true }), row('E')
  ];
  const index = createArticleIndex({ now: () => time, loadArticles: async () => rows, loadStock: async () => [] });
  assert.equal((await index.list({ subfamily: 'Rayas' })).articles[0].isActive, true);
  time = 5;
  assert.deepEqual(await index.filters({ family: 'telas', subfamily: 'Lisa' }), {
    family: ['Áridos', 'Telas'], subfamily: ['Lisa', 'Rayas', 'Verde'], unit: ['M'], productionSection: ['Corte']
  });
  assert.deepEqual(codes((await index.list({ family: 'telas', subfamily: 'lisa', unit: 'm', productionSection: 'corte' })).articles), ['A']);
  const page = await index.list({ query: 'lona', limit: 0 });
  assert.deepEqual(Object.keys(page).sort(), ['articles', 'total']);
  assert.equal(page.total, 5);
  assert.deepEqual(codes(page.articles), ['B']);
  const { articles } = await index.list();
  assert.deepEqual(codes(articles), ['B', 'E', 'A', 'D', 'C']);
  assert.equal(articles[4].isActive, false);
  assert.equal((await index.search({ limit: -3 })).length, 1);
});

test('series desde tres caracteres, redondeo por fila y copias independientes', async () => {
  const index = indexOfRows([row('X'), row('Y')], [
    lot('X', '  Ñ987 ', 0.1234566), lot('X', 'AAA', 0.1234566), lot('X', 'Ñ987', -1, 'B'),
    lot('Y', 'Vacía', 0.0000001)
  ]);
  assert.deepEqual(await index.search({ query: '98' }), []);
  assert.deepEqual(await index.search({ query: 'vacia' }), []);
  assert.deepEqual(codes(await index.search({ query: 'n98' })), ['X']);
  const [x] = (await index.list({ query: '987' })).articles;
  assert.equal(x.stockTotal, -0.753086);
  assert.deepEqual(x.stockSeries, ['AAA', 'Ñ987']);
  assert.deepEqual(x.stocks, [
    { warehouseCode: 'A', warehouse: 'Nave A', quantity: 0.246914 },
    { warehouseCode: 'B', warehouse: 'Nave B', quantity: -1 }
  ]);
  x.stocks[0].quantity = 9;
  x.stockSeries.pop();
  const [again, y] = (await index.list()).articles;
  assert.equal(again.stocks[0].quantity, 0.246914);
  assert.equal(again.stockSeries.length, 2);
  assert.equal(y.stockTotal, null);
});

// El reloj y las promesas pendientes se controlan sin temporizadores.
function fixture() {
  const f = { time: 0, masters: 0, stocks: 0, errors: [],
    articles: () => [row('A')], stock: () => [lot('A', 'LOTE')] };
  f.index = createArticleIndex({
    now: () => f.time, masterSoftMs: 20, masterHardMs: 40, stockSoftMs: 10, stockHardMs: 30,
    missRefreshMs: 5, retryMs: 7, onError: error => f.errors.push(error.message),
    loadArticles: async () => { f.masters++; return f.articles(); },
    loadStock: async () => { f.stocks++; return f.stock(); }
  });
  return f;
}

test('carga inicial compartida, cachés independientes y refresco suave en segundo plano', async () => {
  const f = fixture();
  const { warm, list, filters } = f.index;
  await Promise.all([warm(), list(), filters(), list()]);
  f.time = 9;
  await warm();
  assert.deepEqual([f.masters, f.stocks], [1, 1]);
  f.time = 10;
  const stock = Promise.withResolvers();
  f.stock = () => stock.promise;
  assert.equal((await list()).articles[0].stockTotal, 1);
  assert.deepEqual([f.masters, f.stocks], [1, 2]);
  stock.resolve([lot('A', null, 2)]);
  await warm();
  f.time = 20;
  const master = Promise.withResolvers();
  f.articles = () => master.promise;
  assert.equal((await list()).articles[0].stockTotal, 2);
  assert.deepEqual(codes(await f.index.search()), ['A']);
  f.time = 40;
  const waiting = Promise.all([list(), list()]);
  master.resolve([row('B')]);
  for (const page of await waiting) assert.deepEqual(codes(page.articles), ['B']);
  assert.equal(f.masters, 2);
});

const fail = () => { throw new Error('fallo'); };

test('pasado el límite duro se espera el stock nuevo y se comparte con la búsqueda por serie', async () => {
  const f = fixture();
  await f.index.warm();
  f.time = 31;
  const stock = Promise.withResolvers();
  const started = Promise.withResolvers();
  f.stock = () => {
    started.resolve();
    return stock.promise;
  };
  const page = f.index.list();
  const found = f.index.search({ query: 'nuevo' });
  await started.promise;
  stock.resolve([lot('A', 'Nuevo', 12)]);
  assert.equal((await page).articles[0].stockTotal, 12);
  assert.deepEqual(codes(await found), ['A']);
  assert.equal(f.stocks, 2);
});

test('warm absorbe los errores iniciales y las lecturas sin maestro rechazan', async () => {
  const f = fixture();
  f.articles = f.stock = fail;
  await f.index.warm();
  assert.equal(f.errors.length, 2);
  await assert.rejects(f.index.search(), /fallo/);
  await assert.rejects(f.index.filters(), /fallo/);
  f.articles = () => [row('ABC')];
  await assert.rejects(f.index.list(), /fallo/);
  assert.deepEqual(codes(await f.index.search({ query: 'abc' })), ['ABC']);
});

test('fallos suaves avisan, el maestro sobrevive al límite duro y respeta retryMs', async () => {
  const f = fixture();
  await f.index.warm();
  f.articles = f.stock = fail;
  f.time = 25;
  assert.equal((await f.index.list()).articles[0].stockTotal, 1);
  await f.index.warm();
  assert.equal(f.errors.length, 2);
  f.time = 30;
  await assert.rejects(f.index.list(), /fallo/);
  assert.deepEqual(await f.index.search({ query: 'LOTE' }), []);
  assert.equal(f.stocks, 2);
  f.time = 40;
  assert.deepEqual(codes(await f.index.search()), ['A']);
  assert.equal(f.masters, 3);
  await assert.rejects(f.index.list(), /fallo/);
  assert.equal(f.stocks, 3);
  f.articles = () => [row('B')];
  f.stock = () => [lot('B', 'LOTE')];
  f.time = 46;
  assert.deepEqual(codes(await f.index.search({ query: 'lona' })), ['A']);
  f.time = 47;
  assert.deepEqual(codes(await f.index.search({ query: 'LOTE' })), ['B']);
  assert.deepEqual([f.masters, f.stocks], [4, 4]);
});

test('una consulta sin resultados recarga una vez salvo texto vacío o maestro reciente', async () => {
  const f = fixture();
  f.articles = () => [row('A', { blockedPurchase: true })];
  const { warm, search, list } = f.index;
  await warm();
  f.time = 5;
  assert.deepEqual(await search({ query: 'nuevo' }), []);
  f.time = 6;
  assert.equal((await list({ query: 'A' })).total, 1);
  await list({ family: 'otra' });
  assert.equal(f.masters, 1);
  f.articles = () => [row('Nuevo')];
  const [found, page] = await Promise.all([search({ query: 'nuevo' }), list({ query: 'nuevo' })]);
  assert.deepEqual(codes(found), ['Nuevo']);
  assert.equal(page.total, 1);
  assert.equal(f.masters, 2);
  f.time = 12;
  f.articles = fail;
  assert.deepEqual(await search({ query: 'otro' }), []);
  assert.equal((await list({ query: 'otro' })).total, 0);
  assert.equal(f.masters, 3);
  assert.equal(f.errors.length, 1);
});

test('25.000 artículos con consultas variadas y límites máximos', async t => {
  const rows = Array.from({ length: 25000 }, (_, i) => row('REF' + i, {
    description: 'Lona técnica azul ' + i, productionSection: 'Corte', normaUne: 'UNE123'
  }));
  const index = indexOfRows(rows);
  await index.warm();
  assert.equal((await index.search({ limit: 999 })).length, 100);
  assert.equal((await index.list({ limit: 999 })).articles.length, 600);
  const queries = ['ref', 'azul', 'ref213', 'corte tecnica', 'une123', 'inexistente'];
  const start = performance.now();
  for (let i = 0; i < 60; i++) await index.search({ query: queries[i % queries.length] });
  const average = (performance.now() - start) / 60;
  t.diagnostic(average.toFixed(2) + ' ms por búsqueda en caliente');
  assert.ok(average < 150);
});
