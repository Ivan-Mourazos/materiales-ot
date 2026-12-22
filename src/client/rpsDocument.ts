export type DocumentKind = 'pdf' | 'image' | 'text';

const KINDS: Record<string, DocumentKind> = { pdf: 'pdf', jpg: 'image', jpeg: 'image', png: 'image', gif: 'image', txt: 'text' };

/**
 * Cómo enseña el visor un documento de RPS, según su extensión; null si el navegador no sabe
 * abrirlo (Word, Excel, DWG…) y solo se puede descargar. Son los mismos tipos que el servidor
 * manda para ver en pantalla (INLINE_TYPES, en src/rpsDocuments.js).
 */
export function documentKind(path: string): DocumentKind | null {
  return KINDS[path.trim().split('.').pop()!.toLowerCase()] ?? null;
}

export function documentUrl(idArticle: string, id: string): string {
  return `/api/article-document?${new URLSearchParams({ idArticle, id })}`;
}
