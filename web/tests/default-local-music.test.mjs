import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { musicConfig, resolveMusicOptions } from '../src/config/musicConfig.ts';

test('fresh music options use the local-only six-track list', () => {
  assert.equal(musicConfig.provider, 'local');
  assert.equal(musicConfig.meting, undefined);
  const options = resolveMusicOptions(musicConfig);
  assert.deepEqual(options.playlist.map(t => t.id), [
    'flower','goodbye-future','at-the-edge','innocent-treasures','usagi-flap','flowering-night',
  ]);
  assert.equal(options.playlist.every(t => t.source.startsWith('/assets/music/local-default/')), true);
});

test('missing local media is omitted and a configured public library can still take priority', async () => {
  const { availableMusicOptions } = await import('../src/utils/music/default-local-assets.ts');
  const root = mkdtempSync(join(tmpdir(), 'blog-local-music-test-'));
  try {
    const opts = resolveMusicOptions(musicConfig);
    assert.equal(availableMusicOptions(opts, root), null);
    const directory = join(root, 'assets/music/local-default');
    mkdirSync(directory, {recursive:true});
    writeFileSync(join(directory, 'flower.mp3'), 'synthetic fixture, not audio');
    assert.deepEqual(availableMusicOptions(opts, root).playlist.map(t=>t.id),['flower']);
    const other = {...opts, playlist:[{id:'saved',title:'Public library fixture',source:'/media/saved.mp3'}]};
    assert.deepEqual(availableMusicOptions(other, root), other);
  } finally { rmSync(root, {recursive: true, force: true}); }
});
