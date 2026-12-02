// Pruebas del simulador (sin red): node --test scripts/esp32-simulator/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateReadings, flush } from './simulator.mjs';

const T = (s) => new Date(s);

test('genera intervalos horarios consecutivos hasta la última hora completa', () => {
  const q = { seq: 0, items: [] };
  const r = generateReadings(q, 3, { endAt: T('2026-12-02T14:37:00Z'), pulses: 1 });
  assert.deepEqual(r.map((x) => [x.period_start, x.period_end]), [
    ['2026-12-02T11:00:00.000Z', '2026-12-02T12:00:00.000Z'],
    ['2026-12-02T12:00:00.000Z', '2026-12-02T13:00:00.000Z'],
    ['2026-12-02T13:00:00.000Z', '2026-12-02T14:00:00.000Z'],
  ]);
});

test('una segunda ejecución continúa desde el último intervalo (sin superposición)', () => {
  const q = { seq: 0, items: [] };
  generateReadings(q, 2, { endAt: T('2026-12-02T14:10:00Z'), pulses: 0 });
  const mismaHora = generateReadings(q, 1, { endAt: T('2026-12-02T14:50:00Z'), pulses: 0 });
  assert.equal(mismaHora.length, 0);
  const despues = generateReadings(q, 1, { endAt: T('2026-12-02T17:05:00Z'), pulses: 0 });
  assert.deepEqual(despues.map((x) => x.period_start), ['2026-12-02T14:00:00.000Z', '2026-12-02T15:00:00.000Z', '2026-12-02T16:00:00.000Z']);
  const ids = q.items.map((x) => x.message_id);
  assert.equal(new Set(ids).size, ids.length);
});

test('error de red o 5xx: no se borra nada de la cola', async () => {
  const q = { seq: 0, items: [] };
  generateReadings(q, 2, { endAt: T('2026-12-02T14:00:00Z'), pulses: 1 });
  const caida = await flush(q, { url: 'x', code: 'A', key: 'k', fetchImpl: async () => { throw new Error('sin red'); } });
  assert.equal(caida.removed, 0);
  const e500 = await flush(q, { url: 'x', code: 'A', key: 'k', fetchImpl: async () => new Response('{}', { status: 500 }) });
  assert.equal(e500.removed, 0);
  const e401 = await flush(q, { url: 'x', code: 'A', key: 'k', fetchImpl: async () => new Response('{"ok":false,"error":"unauthorized"}', { status: 401 }) });
  assert.equal(e401.removed, 0);
  assert.equal(q.items.length, 2);
});

test('solo se retiran las lecturas que el servidor respondió', async () => {
  const q = { seq: 0, items: [] };
  generateReadings(q, 3, { endAt: T('2026-12-02T14:00:00Z'), pulses: 1 });
  const [a, b] = q.items;
  const res = await flush(q, { url: 'x', code: 'A', key: 'k', fetchImpl: async () =>
    new Response(JSON.stringify({ ok: true, results: [{ message_id: a.message_id, status: 'accepted' }, { message_id: b.message_id, status: 'rejected' }] }), { status: 200 }) });
  assert.equal(res.removed, 2);
  assert.equal(q.items.length, 1);
});
