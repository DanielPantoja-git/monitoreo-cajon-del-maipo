// Prueba manual en navegador (Firefox headless) de la página Dispositivos (Fase 7, paso 3).
// Requisitos: supabase/tests/e2e/fase7_setup.sql aplicado, `npm run build && npx vite preview --port 4173`,
// y puppeteer-core instalado FUERA del proyecto (no es dependencia); se ejecuta desde esa carpeta:
//   npm i --prefix /tmp/sjm-ui puppeteer-core && cd /tmp/sjm-ui && \
//   OUT=/tmp/sjm-ui SUPA=https://<proyecto>.supabase.co node <repo>/supabase/tests/e2e/fase7_ui.mjs
// Al terminar: supabase/tests/e2e/fase7_cleanup.sql (16 + 1 comprobaciones, U0–U16).
import { createRequire } from 'node:module';
const { default: puppeteer } = await import(createRequire(`${process.cwd()}/`).resolve('puppeteer-core'));
import { generateReadings, flush } from '../../../scripts/esp32-simulator/simulator.mjs';

const BASE = 'http://127.0.0.1:4173';
const OUT = process.env.OUT;
const SUPA = process.env.SUPA;
const R = [];
const ck = (n, ok, d = '') => { R.push(`${ok ? 'PASS' : 'FAIL'} ${n}${ok ? '' : ' → ' + String(d).slice(0, 300)}`); };

const browser = await puppeteer.launch({ browser: 'firefox', executablePath: '/usr/bin/firefox', headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

const text = () => page.evaluate(() => document.body.innerText);
const waitText = (t, timeout = 20000) => page.waitForFunction((x) => document.body.innerText.includes(x), { timeout }, t);
const click = (t) => page.locator(`::-p-text(${t})`).click();
const navLabels = () => page.$$eval('#main-nav nav a', (as) => as.map((a) => a.textContent.trim()));

async function login(email) {
  await page.goto(`${BASE}/ingresar`, { waitUntil: 'networkidle0' });
  await page.type('input[autocomplete="username"]', email);
  await page.type('input[autocomplete="current-password"]', 'E2e-Prueba-2026');
  await page.click('button[type="submit"]');
  await page.waitForFunction(() => !location.pathname.startsWith('/ingresar'), { timeout: 20000 });
}
/** Cierra la sesión del navegador de prueba (almacenamiento de la página, no archivos). */
async function signOut() {
  await page.evaluate(async () => {
    localStorage.clear();
    sessionStorage.clear();
    for (const d of await indexedDB.databases()) {
      await new Promise((r) => { const q = indexedDB.deleteDatabase(d.name); q.onsuccess = q.onerror = q.onblocked = () => r(); });
    }
  });
}

try {
  // 1) Responsable de estación
  await login('e2e-resp@example.invalid');
  await page.goto(`${BASE}/dispositivos`, { waitUntil: 'networkidle0' });
  await waitText('Dispositivos (1)');
  const t1 = await text();
  ck('U0 el nodo simulado SIM-001 de SIM-04 aparece marcado "Simulado", sin botones y sin "NaN"',
    t1.includes('SIM-001') && t1.includes('Simulado') && !t1.includes('NaN') && t1.includes('datos simulados (sin calibración)'), t1.slice(0, 500));
  const nav = await navLabels();
  ck('U1 el responsable (observador) ve "Dispositivos" en el menú y no "Administración"', nav.includes('Dispositivos') && !nav.includes('Administración'), nav);
  await page.screenshot({ path: `${OUT}/1-vacio.png` });

  // 2) Alta
  await click('Nuevo dispositivo');
  await waitText('Registrar y generar clave');
  ck('U2 con una sola estación gestionable, viene preseleccionada (SIM-04)',
    await page.$eval('form select', (s) => s.selectedOptions[0].textContent.includes('SIM-04')));
  const byLabel = (label) => page.$(`::-p-xpath(//label[normalize-space()="${label}"]/following-sibling::input)`);
  await page.type('input[maxlength="32"]', 'e2e-web');
  await page.type('input[placeholder="Nodo San Gabriel"]', 'Nodo de prueba web');
  await (await byLabel('Agua por vuelco (ml)')).type('10');
  await (await byLabel('Diámetro interior (cm)')).type('11,8');
  await waitText('Cada vuelco equivale a');
  const preview = (await text()).match(/Cada vuelco equivale a ([\d,]+) mm/)?.[1];
  ck('U3 vista previa: 10 ml con boca de 11,8 cm ≈ 0,914 mm por vuelco', preview === '0,914', preview);
  await page.screenshot({ path: `${OUT}/2-formulario.png`, fullPage: true });
  await click('Registrar y generar clave');
  await waitText('Esta clave se muestra una sola vez');
  const outs = await page.$$eval('output', (o) => o.map((x) => x.textContent.trim()));
  const [code, key, server] = outs;
  ck('U4 tras registrar se muestran código, clave (32) y servidor', code === 'E2E-WEB' && key?.length === 32 && server === SUPA, outs.join(' | '));
  const listoDisabled = await page.$eval('::-p-xpath(//button[normalize-space()="Listo"])', (b) => b.disabled);
  ck('U5 "Listo" bloqueado hasta confirmar que se guardó la clave', listoDisabled === true);
  await page.screenshot({ path: `${OUT}/3-clave.png`, fullPage: true });
  await page.click('input[type="checkbox"]');
  await click('Listo');
  await waitText('E2E-WEB · Nodo de prueba web');
  const t2 = await text();
  ck('U6 la clave ya no aparece en la página al volver a la lista', !t2.includes(key));
  ck('U7 recién registrado: "Aún no se conecta"', t2.includes('Aún no se conecta'));

  // 3) El equipo envía datos (simulador con la clave mostrada)
  const q = { seq: 0, items: [], node_id: 'WEB' };
  generateReadings(q, 2, { pulses: (h) => (h === 1 ? 2 : 0) });
  const sent = await flush(q, { url: SUPA, code, key });
  ck('U8 el simulador envía con la clave mostrada (2 aceptadas)', sent.http === 200 && sent.removed === 2, JSON.stringify(sent.body));
  await page.reload({ waitUntil: 'networkidle0' });
  await waitText('En línea');
  await click('Ver eventos');
  await waitText('Envío recibido');
  const t3 = await text();
  ck('U9 "En línea", hora NTP y evento con firmware y datos técnicos',
    t3.includes('hora de internet (NTP)') && t3.includes('Firmware sim-1.0.0') && /Último dato técnico: [\d.]+ °C, \d+ % HR/.test(t3), t3.slice(0, 800));
  await page.screenshot({ path: `${OUT}/4-en-linea.png`, fullPage: true });

  // 4) Calibración: 2 pulsos por vuelco
  await click('Calibración');
  await waitText('Calibración de E2E-WEB');
  const sel = await page.$('::-p-xpath(//label[contains(.,"Pulsos por vuelco")]//select)');
  await sel.select('2');
  await click('Guardar cambios');
  await waitText('2 pulsos/vuelco');
  ck('U10 calibración guardada (2 pulsos por vuelco)', true);

  // 5) Clave nueva
  await click('Nueva clave');
  await waitText('La clave actual dejará de funcionar');
  await click('Sí, generar clave nueva');
  await waitText('La clave anterior ya no funciona');
  const key2 = (await page.$$eval('output', (o) => o.map((x) => x.textContent.trim())))[1];
  const hdr = (k) => ({ 'Content-Type': 'application/json', 'X-Device-Code': code, 'X-Device-Key': k });
  const old = await fetch(`${SUPA}/functions/v1/ingest-measurement`, { method: 'POST', headers: hdr(key), body: '{"readings":[]}' });
  const neu = await fetch(`${SUPA}/functions/v1/ingest-measurement`, { method: 'POST', headers: hdr(key2), body: '{"readings":[]}' });
  ck('U11 clave nueva desde la página: la anterior da 401 y la nueva 200', key2 !== key && old.status === 401 && neu.status === 200, `${old.status}/${neu.status}`);
  await page.click('input[type="checkbox"]');
  await click('Listo');

  // 6) Revocar con motivo
  await waitText('E2E-WEB · Nodo de prueba web');
  await click('Revocar');
  await waitText('Motivo (quedará registrado en la bitácora)');
  await page.type('[role="dialog"] textarea', 'Prueba de revocación desde la página');
  await page.screenshot({ path: `${OUT}/5-revocar.png` });
  const confirmBtn = await page.$('::-p-xpath(//div[@role="dialog"]//button[normalize-space()="Revocar"])');
  await confirmBtn.click();
  await waitText('Revocado el');
  ck('U12 revocado: insignia y opción de reactivar con clave nueva', (await text()).includes('Reactivar con clave nueva'));

  // 7) Móvil
  await page.setViewport({ width: 390, height: 844 });
  await page.reload({ waitUntil: 'networkidle0' });
  await waitText('E2E-WEB');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ck('U13 en celular (390 px) no hay desplazamiento horizontal', overflow <= 0, overflow);
  await page.screenshot({ path: `${OUT}/6-movil.png`, fullPage: true });
  await page.setViewport({ width: 1280, height: 900 });

  // 8) Administración quita el permiso → el responsable deja de ver Dispositivos
  await signOut();
  await login('e2e-admin@example.invalid');
  await page.goto(`${BASE}/administracion/cuentas`, { waitUntil: 'networkidle0' });
  await waitText('e2e-resp@example.invalid');
  await page.screenshot({ path: `${OUT}/7-cuentas.png`, fullPage: true });
  const pressedBefore = await page.$eval('button[aria-pressed="true"]', (b) => b.textContent.trim());
  await page.click('button[aria-pressed="true"]');
  await waitText('Sin dispositivos');
  ck('U14 la administración ve "Gestiona dispositivos" y lo puede quitar', pressedBefore.includes('Gestiona dispositivos'), pressedBefore);
  await signOut();
  await login('e2e-resp@example.invalid');
  await page.goto(`${BASE}/dispositivos`, { waitUntil: 'networkidle0' });
  await waitText('No tiene dispositivos a su cargo');
  const nav2 = await navLabels();
  ck('U15 sin el permiso: el menú ya no muestra Dispositivos y la página lo explica', !nav2.includes('Dispositivos'), nav2);

  ck('U16 sin errores de JavaScript en la página', errors.length === 0, errors.join(' | '));
} catch (e) {
  R.push('FAIL excepción: ' + (e?.message ?? e));
  await page.screenshot({ path: `${OUT}/error.png`, fullPage: true }).catch(() => {});
  R.push('Texto visible: ' + (await text().catch(() => '')).slice(0, 600).replace(/\n/g, ' / '));
} finally {
  await browser.close();
}
console.log(R.join('\n'));
console.log(`Total: ${R.filter((x) => /^(PASS|FAIL)/.test(x)).length} · Fallidas: ${R.filter((x) => x.startsWith('FAIL')).length}`);
