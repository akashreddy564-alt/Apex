#!/usr/bin/env node
/**
 * Uploads Summit's landmark photos to the public `summit` bucket
 * (migration 036) and points data/landmarks.json at them.
 *
 *   read -rs SUPABASE_SERVICE_ROLE_KEY; export SUPABASE_SERVICE_ROLE_KEY; node scripts/summit/upload.mjs
 *   node scripts/summit/upload.mjs --check     every photo URL answers 200
 *
 * The project URL comes from EXPO_PUBLIC_SUPABASE_URL in .env. The service
 * role key never goes in .env or the app: pass it for this one command.
 * Photos already in the bucket are skipped, so a rerun only sends new ones.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const DATA = join(ROOT, 'data', 'landmarks.json');
const PHOTOS = join(HERE, 'photos');
const BUCKET = 'summit';

function envUrl() {
  if (process.env.EXPO_PUBLIC_SUPABASE_URL) return process.env.EXPO_PUBLIC_SUPABASE_URL;
  const env = existsSync(join(ROOT, '.env')) ? readFileSync(join(ROOT, '.env'), 'utf8') : '';
  return /^EXPO_PUBLIC_SUPABASE_URL=(.+)$/m.exec(env)?.[1]?.trim();
}

async function check(landmarks) {
  let bad = 0;
  for (const l of landmarks) {
    const res = await fetch(l.photo.url, { method: 'HEAD' });
    if (!res.ok) {
      bad++;
      console.log(`  ${res.status} ${l.id} ${l.photo.url}`);
    }
  }
  console.log(bad ? `${bad} of ${landmarks.length} photos failed` : `all ${landmarks.length} photos load`);
  process.exit(bad ? 1 : 0);
}

async function main() {
  const catalog = JSON.parse(readFileSync(DATA, 'utf8'));
  if (process.argv.includes('--check')) return check(catalog.landmarks);

  const base = envUrl();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base) throw new Error('EXPO_PUBLIC_SUPABASE_URL is not set (.env)');
  if (!key) throw new Error('Run with SUPABASE_SERVICE_ROLE_KEY=... for this command only');
  const publicUrl = (id) => `${base}/storage/v1/object/public/${BUCKET}/${id}.jpg`;

  let sent = 0;
  for (const l of catalog.landmarks) {
    const file = join(PHOTOS, `${l.id}.jpg`);
    if (!existsSync(file)) {
      console.log(`  no local photo for ${l.id}; run build.mjs first`);
      continue;
    }
    const target = publicUrl(l.id);
    if (l.photo.url !== target) {
      const head = await fetch(target, { method: 'HEAD' });
      if (!head.ok) {
        const res = await fetch(`${base}/storage/v1/object/${BUCKET}/${l.id}.jpg`, {
          method: 'POST',
          headers: {
            // A legacy service_role key is a JWT and goes in Authorization too. A new
            // sb_secret_ key is not a JWT: send it as apikey only and the gateway
            // signs the request ("Invalid Compact JWS" otherwise).
            ...(key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}),
            apikey: key,
            'Content-Type': 'image/jpeg',
            'x-upsert': 'true',
            'cache-control': 'max-age=31536000',
          },
          body: readFileSync(file),
        });
        if (!res.ok) throw new Error(`${l.id}: ${res.status} ${await res.text()}`);
        sent++;
      }
      l.photo.url = target;
    }
  }
  writeFileSync(DATA, JSON.stringify(catalog, null, 2) + '\n');
  console.log(`${sent} uploaded; data/landmarks.json now points at the ${BUCKET} bucket`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
