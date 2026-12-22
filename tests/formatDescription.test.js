import test from 'node:test';
import assert from 'node:assert/strict';
import { formatDescription } from '../src/client/utils.ts';

test('los «:» con los que RPS separa los atributos pasan a « · »', () => {
  assert.equal(formatDescription('LONA ACRILICA MASACRIL 300 :NEGRO 2170 :120 AN'), 'Lona acrilica masacril 300 · negro 2170 · 120 an');
  assert.equal(formatDescription('TENSOR CARRACA :ACERO INOX A4 :25 MM'), 'Tensor carraca · acero inox a4 · 25 mm');
});

test('no toca proporciones, texto normal ni valores vacíos', () => {
  assert.match(formatDescription('ESCALA 1:50'), /1:50$/);
  assert.equal(formatDescription('Nota: revisar'), 'Nota: revisar');
  assert.equal(formatDescription(null), '');
  assert.equal(formatDescription(''), '');
});
