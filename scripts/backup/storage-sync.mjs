// Descarga (backup) o sube (restore) TODOS los archivos de los buckets de fotos.
// Uso:
//   node scripts/backup/storage-sync.mjs download <carpeta>
//   node scripts/backup/storage-sync.mjs upload   <carpeta>
// Requiere SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY (NUNCA en el frontend ni en el repositorio).
import { createClient } from '@supabase/supabase-js';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';

const [mode, dir] = process.argv.slice(2);
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!['download', 'upload'].includes(mode) || !dir) throw new Error('Uso: storage-sync.mjs download|upload <carpeta>');
if (!url || !key) throw new Error('Defina SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY');
const sb = createClient(url, key, { auth: { persistSession: false } });
const BUCKETS = ['photos-original', 'photos-public'];

async function listAll(bucket, prefix = '') {
  const out = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await sb.storage.from(bucket).list(prefix, { limit: 1000, offset });
    if (error) throw error;
    for (const e of data) {
      const path = prefix ? `${prefix}/${e.name}` : e.name;
      if (e.id === null) out.push(...(await listAll(bucket, path))); // carpeta
      else out.push(path);
    }
    if (data.length < 1000) return out;
  }
}

async function walk(d) {
  const out = [];
  for (const e of await readdir(d, { withFileTypes: true })) {
    const p = join(d, e.name);
    if (e.isDirectory()) out.push(...(await walk(p)));
    else out.push(p);
  }
  return out;
}

let total = 0;
for (const bucket of BUCKETS) {
  if (mode === 'download') {
    for (const path of await listAll(bucket)) {
      const { data, error } = await sb.storage.from(bucket).download(path);
      if (error) throw new Error(`${bucket}/${path}: ${error.message}`);
      const dest = join(dir, bucket, path);
      await mkdir(dirname(dest), { recursive: true });
      await writeFile(dest, Buffer.from(await data.arrayBuffer()));
      total++;
    }
  } else {
    const base = join(dir, bucket);
    let files = [];
    try { files = await walk(base); } catch { continue; }
    for (const f of files) {
      const path = relative(base, f).split('\\').join('/');
      const { error } = await sb.storage.from(bucket).upload(path, await readFile(f), { contentType: 'image/jpeg', upsert: true });
      if (error) throw new Error(`${bucket}/${path}: ${error.message}`);
      total++;
    }
  }
}
console.log(`${mode === 'download' ? 'Descargados' : 'Subidos'}: ${total} archivos`);
