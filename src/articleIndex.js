import { detectWidth } from './width.js';

export const secondaryFamilies = Object.freeze([
  'OFICINA', 'PERSONAL', 'SERVICIOS DIVERSOS. FACTURAS DIRECTAS',
  'HERRAMIENTAS', 'INFORMATICA', 'REPARACION Y MANTENIMIENTO (COMPRAS)',
  'MAQUINARIA', 'VEHICULOS', 'PROVISIONAL', 'PORTES',
  'PUBLICIDAD  EN DIRECTORIOS, PRENSA, RADIO Y ESCRIT', 'REGALOS',
  'SUSCRIPCION REVISTAS, WEBS, ETC.', 'TRABAJOS CLIENTES', 'GAS'
]);

const normalize = value => String(value ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toUpperCase();
const clean = value => normalize(value).trim();
const compare = new Intl.Collator('es', { sensitivity: 'base' }).compare;
const secondary = new Set(secondaryFamilies);

function secondaryStatus(family, description) {
  return !family || secondary.has(family) ||
    (family.includes('(VENTAS)') && !description.includes('DURASKIN'));
}

export function isSecondary(family, description = '') {
  if (family && typeof family === 'object') return isSecondary(family.family, family.description);
  return secondaryStatus(clean(family), normalize(description));
}

function buildMaster(rows) {
  const seen = new Set();
  const byCode = [];
  for (const row of rows) {
    if (seen.has(row.idArticle)) continue;
    seen.add(row.idArticle);
    const code = normalize(row.code);
    const description = normalize(row.description);
    const productionSection = clean(row.productionSection);
    const family = clean(row.family);
    const subfamily = clean(row.subfamily);
    const text = [code, description, productionSection, normalize(row.normaUne),
      normalize(row.productLine), family, subfamily].join(' ');
    const article = {
      ...row,
      inactiveDate: row.inactiveDate?.toISOString() ?? null,
      blockedPurchase: Boolean(row.blockedPurchase),
      blockedManufacturing: Boolean(row.blockedManufacturing),
      hasImage: Boolean(row.hasImage)
    };
    byCode.push({
      article, code, description, productionSection, family, subfamily, text,
      unit: clean(row.unitCode),
      until: row.inactiveDate?.getTime() ?? Infinity,
      blocked: article.blockedPurchase || article.blockedManufacturing,
      secondary: secondaryStatus(family, description)
    });
  }
  byCode.sort((a, b) => compare(a.code, b.code));
  const catalog = byCode.slice().sort((a, b) => a.blocked - b.blocked ||
    a.secondary - b.secondary || compare(a.family, b.family) || compare(a.subfamily, b.subfamily));
  return { byCode, catalog };
}

function orderByUsage(master, usage) {
  // La ordenación estable conserva el orden por código en los empates.
  master.byUsage = master.byCode.slice().sort((a, b) => a.blocked - b.blocked ||
    (usage.get(b.code.trim()) ?? 0) - (usage.get(a.code.trim()) ?? 0));
}

function buildStock(rows) {
  const stock = new Map();
  for (const { idArticle, warehouseCode, warehouse, series, quantity } of rows) {
    // Sumar en millonésimas evita acumular errores decimales.
    const amount = Math.round(Number(quantity) * 1e6);
    if (!amount) continue;
    let group = stock.get(idArticle);
    if (!group) {
      group = { total: 0, warehouses: new Map(), series: new Set() };
      stock.set(idArticle, group);
    }
    group.total += amount;
    if (series?.trim()) group.series.add(series.trim());
    const key = JSON.stringify([warehouseCode, warehouse]);
    const item = group.warehouses.get(key) ?? { warehouseCode, warehouse, quantity: 0 };
    item.quantity += amount;
    group.warehouses.set(key, item);
  }
  for (const [id, group] of stock) {
    const stocks = [...group.warehouses.values()].sort((a, b) => compare(a.warehouseCode, b.warehouseCode));
    for (const item of stocks) item.quantity /= 1e6;
    const stockSeries = [...group.series].sort();
    stock.set(id, { stocks, stockSeries, stockTotal: group.total / 1e6, keys: stockSeries.map(normalize) });
  }
  return stock;
}

function result(entry, time, stock) {
  const article = { ...entry.article, isActive: entry.until > time, ...detectWidth(entry.article) };
  if (stock) {
    const info = stock.get(article.idArticle);
    article.stockTotal = info?.stockTotal ?? null;
    article.stocks = info?.stocks.map(item => ({ ...item })) ?? [];
    article.stockSeries = info?.stockSeries.slice() ?? [];
  }
  return article;
}

function matches(entry, q, tokens, stock) {
  if (!q) return true;
  // Con un único token idéntico, el texto completo ya cubre los tres campos directos.
  if (tokens.length === 1 && tokens[0] === q) {
    if (entry.text.includes(q)) return true;
  } else {
    if (entry.code.includes(q) || entry.description.includes(q) || entry.productionSection.includes(q)) return true;
    if (tokens.length && tokens.every(token => entry.text.includes(token))) return true;
  }
  return q.length >= 3 && stock?.get(entry.article.idArticle)?.keys.some(key => key.includes(q));
}

const bound = (limit, max) => Math.max(1, Math.min(max, Math.trunc(Number(limit)) || 1));

function select(master, stock, time, q, options, listing) {
  const tokens = q.split(/[\s,;:|/\\._-]+/).filter(token => token.length >= 2).slice(0, 8);
  const family = clean(options.family);
  const subfamily = clean(options.subfamily);
  const unit = clean(options.unit);
  const section = clean(options.productionSection);
  const limit = listing ? bound(options.limit ?? 100, 600) : bound(options.limit ?? 25, 100);
  const buckets = [];
  let total = 0;
  const entries = listing ? (!q && master.byUsage) || master.catalog : master.byCode;
  for (const entry of entries) {
    if (listing && ((family && family !== entry.family) || (subfamily && subfamily !== entry.subfamily) ||
      (unit && unit !== entry.unit) || (section && section !== entry.productionSection))) continue;
    if (!matches(entry, q, tokens, stock)) continue;
    const inactive = entry.until <= time;
    total++;
    // Cada grupo conserva el orden precalculado. Solo guardamos una página por grupo.
    const codeRank = q && entry.code === q ? 0 : entry.code.startsWith(q) ? 1 : 2;
    let rank;
    if (listing) {
      rank = codeRank * 2 + Number(inactive);
    } else {
      // Los exactos preceden a todos, incluso si están de baja.
      const priority = codeRank === 0 ? Number(inactive) : 1 + codeRank + 2 * inactive;
      const prefix = entry.description.startsWith(q);
      rank = (priority * 2 + Number(entry.secondary)) * 2 + Number(!prefix);
      rank *= tokens.length + 1;
      for (const token of tokens) if (!entry.code.includes(token)) rank++;
    }
    const bucket = buckets[rank] ??= [];
    if (bucket.length < limit) bucket.push(entry);
  }
  const articles = [];
  for (const bucket of buckets) {
    if (!bucket) continue;
    for (const entry of bucket) {
      articles.push(result(entry, time, listing ? stock : undefined));
      if (articles.length === limit) return { articles, total };
    }
  }
  return { articles, total };
}

function cache(load, build, soft, hard, keepExpired, now, retryMs, onError) {
  let data;
  let loadedAt;
  let pending;
  let retryAt = -Infinity;
  let failure;

  function refresh() {
    if (!pending) {
      pending = Promise.resolve().then(load).then(build).then(next => {
        data = next;
        loadedAt = now();
        retryAt = -Infinity;
        return next;
      }).catch(error => {
        failure = error;
        retryAt = now() + retryMs;
        // Un fallo del propio aviso tampoco debe romper el refresco.
        Promise.resolve().then(() => onError(error)).catch(() => {});
        throw error;
      }).finally(() => { pending = undefined; });
    }
    return pending;
  }

  async function read(warming = false) {
    const time = now();
    if (!data) return refresh();
    const age = time - loadedAt;
    if (age < soft) return data;
    if (time < retryAt) {
      if (!keepExpired && age >= hard) throw failure;
      return data;
    }
    if (!warming && age < hard) {
      refresh().catch(() => {});
      return data;
    }
    try {
      return await refresh();
    } catch (error) {
      if (!keepExpired && now() - loadedAt >= hard) throw error;
      return data;
    }
  }

  async function afterMiss(previous, threshold) {
    if (previous !== data) return data;
    const time = now();
    if (time - loadedAt <= threshold || time < retryAt) return previous;
    return refresh().catch(() => previous);
  }

  return { read, afterMiss };
}

export function createArticleIndex({
  loadArticles, loadStock, loadUsage, now = Date.now,
  masterSoftMs = 5 * 60_000, masterHardMs = 30 * 60_000,
  stockSoftMs = 60_000, stockHardMs = 3 * 60_000,
  missRefreshMs = 30_000, retryMs = 30_000, onError = () => {}
}) {
  let latestMaster;
  let usage;
  let nextUsageAt = -Infinity;
  const master = cache(loadArticles, rows => {
    latestMaster = buildMaster(rows);
    if (usage) orderByUsage(latestMaster, usage);
    return latestMaster;
  }, masterSoftMs, masterHardMs, true, now, retryMs, onError);
  const stock = cache(loadStock, buildStock, stockSoftMs, stockHardMs, false, now, retryMs, onError);

  function refreshUsage() {
    if (!loadUsage || now() < nextUsageAt) return;
    nextUsageAt = Infinity;
    Promise.resolve().then(loadUsage).then(rows => {
      usage = new Map(rows.map(({ code, uses }) => [clean(code), Number(uses)]));
      if (latestMaster) orderByUsage(latestMaster, usage);
      nextUsageAt = now() + 12 * 60 * 60_000;
    }).catch(error => {
      // Si ya había un orden por uso, se conserva: sigue siendo mejor que el alfabético.
      nextUsageAt = now() + 5 * 60_000;
      return onError(error);
    }).catch(() => {});
  }

  async function lookup(options, listing) {
    refreshUsage();
    const q = clean(options.query);
    const [snapshot, inventory] = await Promise.all([
      master.read(),
      listing ? stock.read() : q.length >= 3 ? stock.read().catch(() => undefined) : undefined
    ]);
    const page = select(snapshot, inventory, now(), q, options, listing);
    if (q && !page.total) {
      const updated = await master.afterMiss(snapshot, missRefreshMs);
      if (updated !== snapshot) return select(updated, inventory, now(), q, options, listing);
    }
    return page;
  }

  async function filters({ family, subfamily } = {}) {
    const { catalog } = await master.read();
    const selectedFamily = clean(family);
    const selectedSubfamily = clean(subfamily);
    const facets = { family: new Map(), subfamily: new Map(), unit: new Map(), productionSection: new Map() };
    function add(entry, field) {
      if (entry[field]) facets[field].set(entry[field], entry.article[field === 'unit' ? 'unitCode' : field].trim());
    }
    for (const entry of catalog) {
      const familyMatch = !selectedFamily || selectedFamily === entry.family;
      const subfamilyMatch = !selectedSubfamily || selectedSubfamily === entry.subfamily;
      if (subfamilyMatch) add(entry, 'family');
      if (familyMatch) add(entry, 'subfamily');
      if (familyMatch && subfamilyMatch) {
        add(entry, 'unit');
        add(entry, 'productionSection');
      }
    }
    return Object.fromEntries(Object.entries(facets).map(([field, values]) => [field, [...values.values()].sort(compare)]));
  }

  return {
    async search(options = {}) { return (await lookup(options, false)).articles; },
    list: (options = {}) => lookup(options, true),
    filters,
    async warm() {
      refreshUsage();
      await Promise.allSettled([master.read(true), stock.read(true)]);
    }
  };
}
