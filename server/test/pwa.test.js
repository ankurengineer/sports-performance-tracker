import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const pub = new URL('../../client/public/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('manifest.json', pub), 'utf8'));

test('manifest has the required fields', () => {
  assert.equal(manifest.name, 'Sports Performance Tracker');
  assert.equal(manifest.short_name, 'Sports Tracker');
  assert.equal(manifest.display, 'standalone');
  for (const key of ['description', 'start_url', 'scope', 'background_color', 'theme_color']) assert.ok(manifest[key], key);
});

test('every image in the manifest exists with the declared size', () => {
  for (const image of [...manifest.icons, ...manifest.screenshots]) {
    const png = readFileSync(new URL(`.${image.src}`, pub));
    assert.equal(png.toString('ascii', 1, 4), 'PNG', image.src);
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, image.sizes, image.src);
  }
});
