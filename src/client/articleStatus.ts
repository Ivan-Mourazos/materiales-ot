import type { Article } from './types';

export type ArticleStatus = { kind: 'active' | 'blocked' | 'inactive'; label: string };

/**
 * Estado de un artículo en RPS. En las búsquedas sale todo (Iván, 22/12/2026) y el estado se
 * enseña con esta marca, en vez de esconder los bloqueados y los de baja con casillas.
 */
export function articleStatus(article: Pick<Article, 'isActive' | 'inactiveDate' | 'blockedPurchase' | 'blockedManufacturing'>): ArticleStatus {
  // La ficha trae la fecha de baja pero no `isActive`; una baja con fecha futura aún está activa
  const inactive = article.isActive === false || Boolean(article.inactiveDate && Date.parse(article.inactiveDate) <= Date.now());
  if (inactive) return { kind: 'inactive', label: 'De baja' };
  if (article.blockedPurchase && article.blockedManufacturing) return { kind: 'blocked', label: 'Bloqueado' };
  if (article.blockedManufacturing) return { kind: 'blocked', label: 'No se fabrica' };
  if (article.blockedPurchase) return { kind: 'blocked', label: 'No se compra' };
  return { kind: 'active', label: 'Activo' };
}
