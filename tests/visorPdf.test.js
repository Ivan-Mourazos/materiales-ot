import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { documentKind, documentUrl } from '../src/client/rpsDocument.ts';
import { INLINE_TYPES } from '../src/rpsDocuments.js';
import {
  CLAVE_ENCAJE_DOCUMENTOS,
  TOPE_PIXELES_LIENZO,
  ZOOM_MAX,
  ZOOM_MIN,
  acotarZoom,
  alternarEncaje,
  crearCacheDocumentos,
  escalaDeLienzo,
  escalaParaEncaje,
  factorRueda,
  giroIntercambia,
  guardarEncaje,
  leerEncaje,
  pixelRatio,
  rotacionTotal,
  siguienteGiro
} from '../src/client/visorPdf.ts';

const cerca = (valor, esperado) => assert.ok(Math.abs(valor - esperado) < 0.005, `${valor} ≈ ${esperado}`);

// A4 vertical en puntos PDF, que es lo que da getViewport({ scale: 1 }).
const A4 = { ancho: 595, alto: 842 };

test('el giro da la vuelta entera en cuatro', () => {
  // Hacia la IZQUIERDA (contra las agujas del reloj), pedido por Iván el
  // 23/09/2026: los partes escaneados tumbados se enderezan así de un toque.
  assert.equal(siguienteGiro(0), 270);
  assert.equal(siguienteGiro(270), 180);
  assert.equal(siguienteGiro(180), 90);
  assert.equal(siguienteGiro(90), 0);
});

test('solo el cuarto impar intercambia ancho y alto', () => {
  assert.equal(giroIntercambia(90), true);
  assert.equal(giroIntercambia(270), true);
  assert.equal(giroIntercambia(0), false);
  assert.equal(giroIntercambia(180), false);
});

test('el giro del botón se SUMA al que ya trae la página', () => {
  // Escáner que guarda la hoja tumbada con /Rotate 90: girar 270 la endereza.
  assert.equal(rotacionTotal(90, 270), 0);
  assert.equal(rotacionTotal(0, 90), 90);
  assert.equal(rotacionTotal(270, 180), 90);
});

test('página entera: manda el lado que antes se sale', () => {
  // Hueco apaisado: el A4 de pie lo limita el alto.
  cerca(escalaParaEncaje(A4, 0, { ancho: 1000, alto: 421 }, 'Fit'), 0.5);
});

test('al ancho y al alto usan solo su eje', () => {
  const hueco = { ancho: 1190, alto: 421 };
  cerca(escalaParaEncaje(A4, 0, hueco, 'FitH'), 2);
  cerca(escalaParaEncaje(A4, 0, hueco, 'FitV'), 0.5);
});

test('girado un cuarto, el ancho de la hoja es su alto de antes', () => {
  // Tumbado, el A4 mide 842 de ancho: al ancho de un hueco de 842 es escala 1.
  cerca(escalaParaEncaje(A4, 90, { ancho: 842, alto: 2000 }, 'FitH'), 1);
  cerca(escalaParaEncaje(A4, 270, { ancho: 842, alto: 2000 }, 'FitH'), 1);
  cerca(escalaParaEncaje(A4, 180, { ancho: 595, alto: 2000 }, 'FitH'), 1);
});

test('sin hueco medido todavía no devuelve cero ni infinito', () => {
  assert.equal(escalaParaEncaje(A4, 0, { ancho: 0, alto: 0 }, 'Fit'), 1);
  assert.equal(escalaParaEncaje({ ancho: 0, alto: 0 }, 0, { ancho: 500, alto: 500 }, 'Fit'), 1);
});

test('el zoom tiene suelo y techo, y lo que no es número vuelve a 1', () => {
  assert.equal(acotarZoom(100), ZOOM_MAX);
  assert.equal(acotarZoom(0.01), ZOOM_MIN);
  assert.equal(acotarZoom(1.5), 1.5);
  assert.equal(acotarZoom(Number.NaN), 1);
});

test('acercar y alejar lo mismo vuelve al mismo sitio', () => {
  cerca(factorRueda(-100) * factorRueda(100), 1);
  assert.ok(factorRueda(-100) > 1); // rueda hacia arriba acerca
});

test('el pixel ratio no baja de 1 ni pasa de 2', () => {
  assert.equal(pixelRatio(3), 2);
  assert.equal(pixelRatio(1.5), 1.5);
  assert.equal(pixelRatio(0.5), 1);
  assert.equal(pixelRatio(Number.NaN), 1);
});

test('un almacenamiento capado no revienta ni al leer ni al guardar', () => {
  const capado = {
    getItem: () => {
      throw new Error('SecurityError');
    },
    setItem: () => {
      throw new Error('QuotaExceededError');
    }
  };
  assert.equal(leerEncaje(capado, CLAVE_ENCAJE_DOCUMENTOS), 'Fit');
  assert.doesNotThrow(() => guardarEncaje(capado, CLAVE_ENCAJE_DOCUMENTOS, 'FitH'));
});

test('el encaje guardado se lee; lo que no lo es, es la página entera', () => {
  assert.equal(leerEncaje({ getItem: () => 'FitH' }, CLAVE_ENCAJE_DOCUMENTOS), 'FitH');
  assert.equal(leerEncaje({ getItem: () => 'FitV' }, CLAVE_ENCAJE_DOCUMENTOS), 'FitV');
  assert.equal(leerEncaje({ getItem: () => 'basura' }, CLAVE_ENCAJE_DOCUMENTOS), 'Fit');
  assert.equal(leerEncaje({ getItem: () => null }, CLAVE_ENCAJE_DOCUMENTOS), 'Fit');
  assert.equal(leerEncaje(undefined, CLAVE_ENCAJE_DOCUMENTOS), 'Fit');
  assert.equal(
    leerEncaje(
      {
        getItem: () => {
          throw new Error('SecurityError');
        }
      },
      CLAVE_ENCAJE_DOCUMENTOS
    ),
    'Fit'
  );
});

test('el encaje se guarda en su clave', () => {
  const setItem = mock.fn();
  guardarEncaje({ setItem }, CLAVE_ENCAJE_DOCUMENTOS, 'FitV');
  assert.deepEqual(setItem.mock.calls[0].arguments, [CLAVE_ENCAJE_DOCUMENTOS, 'FitV']);
  assert.doesNotThrow(() =>
    guardarEncaje(
      {
        setItem: () => {
          throw new Error('QuotaExceededError');
        }
      },
      CLAVE_ENCAJE_DOCUMENTOS,
      'FitH'
    )
  );
});

test('pulsar el encaje puesto vuelve a la página entera; otro, cambia a ese', () => {
  assert.equal(alternarEncaje('Fit', 'FitH'), 'FitH');
  assert.equal(alternarEncaje('FitH', 'FitH'), 'Fit');
  assert.equal(alternarEncaje('FitH', 'FitV'), 'FitV');
  assert.equal(alternarEncaje('FitV', 'FitV'), 'Fit');
});

const docFalso = () => ({ destroy: mock.fn() });

test('la caché devuelve el mismo documento sin volver a abrirlo', async () => {
  const abrir = mock.fn(async () => docFalso());
  const cache = crearCacheDocumentos(abrir, 5);
  const a = await cache.obtener('/a.pdf');
  const b = await cache.obtener('/a.pdf');
  assert.equal(a, b);
  assert.equal(abrir.mock.callCount(), 1);
});

test('pasado el tope, suelta el más antiguo, no el último que se miró', async () => {
  const cache = crearCacheDocumentos(async () => docFalso(), 2);
  const a = await cache.obtener('/a.pdf');
  await cache.obtener('/b.pdf');
  await cache.obtener('/a.pdf'); // a vuelve a ser el más reciente
  await cache.obtener('/c.pdf'); // sale b, no a
  await Promise.resolve();
  assert.equal(cache.tamano, 2);
  assert.equal(a.destroy.mock.callCount(), 0);
});

test('el destruido es el que salió', async () => {
  const docs = {};
  const cache = crearCacheDocumentos(async (url) => (docs[url] = docFalso()), 1);
  await cache.obtener('/a.pdf');
  await cache.obtener('/b.pdf');
  await Promise.resolve();
  assert.equal(docs['/a.pdf'].destroy.mock.callCount(), 1);
  assert.equal(docs['/b.pdf'].destroy.mock.callCount(), 0);
});

test('por debajo del tope, el lienzo se pinta a la escala pedida', () => {
  // A4 a escala 2: unos 2,3 Mpx, muy por debajo del tope.
  assert.equal(escalaDeLienzo(A4.ancho, A4.alto, 2), 2);
});

test('por encima del tope, el área del lienzo se recorta cerca del tope', () => {
  // A4 a escala 10: 595*10 x 842*10 = casi 50 Mpx, por encima del tope.
  const escala = escalaDeLienzo(A4.ancho, A4.alto, 10);
  assert.ok(escala < 10);
  const area = A4.ancho * escala * (A4.alto * escala);
  assert.ok(area <= TOPE_PIXELES_LIENZO);
  assert.ok(area >= TOPE_PIXELES_LIENZO * 0.99);
});

test('medidas a cero o sin número no rompen la cuenta: devuelven la escala pedida', () => {
  assert.equal(escalaDeLienzo(0, 0, 3), 3);
  assert.equal(escalaDeLienzo(Number.NaN, A4.alto, 3), 3);
  assert.equal(escalaDeLienzo(A4.ancho, Number.NaN, 3), 3);
  assert.equal(escalaDeLienzo(-1, A4.alto, 3), 3);
});

test('un fallo no se queda en la caché: el siguiente intento vuelve a abrir', async () => {
  let intentos = 0;
  const cache = crearCacheDocumentos(async () => {
    intentos++;
    if (intentos === 1) throw new Error('404');
    return docFalso();
  }, 5);
  await assert.rejects(cache.obtener('/a.pdf'), /404/);
  assert.ok(await cache.obtener('/a.pdf'));
  assert.equal(intentos, 2);
});

test('un documento fijado no se destruye aunque la caché pase de largo el tope', async () => {
  const docs = {};
  const cache = crearCacheDocumentos(async (url) => (docs[url] = docFalso()), 2);
  cache.fijar('/visto.pdf');
  await cache.obtener('/visto.pdf');
  for (const u of ['/a.pdf', '/b.pdf', '/c.pdf', '/d.pdf']) await cache.obtener(u);
  await Promise.resolve();
  assert.equal(docs['/visto.pdf'].destroy.mock.callCount(), 0);
  assert.equal(cache.tamano, 2);
  // Y sigue en la caché: volver a pedirlo no lo abre otra vez.
  await cache.obtener('/visto.pdf');
  assert.equal(Object.keys(docs).filter((u) => u === '/visto.pdf').length, 1);
});

test('soltarlo deja que el siguiente recorte lo destruya, y no antes', async () => {
  const docs = {};
  const abrir = mock.fn(async (url) => (docs[url] = docFalso()));
  const cache = crearCacheDocumentos(abrir, 1);
  const soltar = cache.fijar('/visto.pdf');
  await cache.obtener('/visto.pdf');
  await cache.obtener('/a.pdf');
  await Promise.resolve();
  // Con todo lo que sobra fijado, se queda por encima del tope un rato.
  assert.equal(cache.tamano, 1);
  assert.equal(docs['/visto.pdf'].destroy.mock.callCount(), 0);
  const soltarA = cache.fijar('/b.pdf');
  await cache.obtener('/b.pdf');
  await Promise.resolve();
  assert.equal(cache.tamano, 2);
  soltar();
  await Promise.resolve();
  assert.equal(docs['/visto.pdf'].destroy.mock.callCount(), 1);
  assert.equal(cache.tamano, 1);
  soltarA();
});

test('soltar dos veces suelta una sola', async () => {
  const docs = {};
  const cache = crearCacheDocumentos(async (url) => (docs[url] = docFalso()), 1);
  const soltar1 = cache.fijar('/visto.pdf');
  cache.fijar('/visto.pdf'); // un segundo visor del mismo documento
  await cache.obtener('/visto.pdf');
  await cache.obtener('/a.pdf');
  soltar1();
  soltar1();
  await cache.obtener('/b.pdf');
  await Promise.resolve();
  assert.equal(docs['/visto.pdf'].destroy.mock.callCount(), 0);
});

test('un destroy que falla no deja un rechazo sin atender', async () => {
  const sueltos = [];
  const oir = (e) => sueltos.push(e);
  process.on('unhandledRejection', oir);
  try {
    const cache = crearCacheDocumentos(
      async () => ({ destroy: () => Promise.reject(new Error('worker muerto')) }),
      1
    );
    await cache.obtener('/a.pdf');
    await cache.obtener('/b.pdf');
    // El evento sale en una vuelta posterior del bucle, no en un microtask.
    await new Promise((r) => setTimeout(r, 20));
    assert.deepEqual(sueltos, []);
  } finally {
    process.off('unhandledRejection', oir);
  }
});

test('el visor abre justo los tipos que el servidor manda para ver en pantalla', () => {
  for (const extension of Object.keys(INLINE_TYPES)) assert.ok(documentKind(`ficha.${extension}`), extension);
  assert.equal(documentKind('file://\\\\192.168.0.128\\RPS\\COMPRAS\\FOTOS\\CONF. TGM.JPG'), 'image');
  assert.equal(documentKind('ABHIERRO.pdf '), 'pdf');
  for (const ruta of ['plano.dwg', 'hoja.xlsx', 'sin-extension', '']) assert.equal(documentKind(ruta), null);
});

test('la dirección del documento escapa los identificadores', () => {
  assert.equal(documentUrl('a b', '1&2'), '/api/article-document?idArticle=a+b&id=1%262');
});
