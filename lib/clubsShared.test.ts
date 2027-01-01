import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// The website is built on its own, so it can't import from here. These are the
// same files in both places: change one, copy it to the other.
for (const file of ['club', 'clubCalls', 'words', 'finder', 'boards']) {
  test(`${file} is the same in the app and on the website`, () => {
    const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.equal(read(`./clubs/${file}.ts`), read(`../site/lib/${file}.ts`), `cp site/lib/${file}.ts lib/clubs/`);
  });
}
