// 내 컴퓨터에서 보는 서버. 윈도에서 첫 화면이 자기에게 끝없이 되돌아간 적이 있습니다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from '../src/serve.mjs';

test('첫 화면과 아래 화면이 열리고, 빗금이 없으면 한 번만 되돌리고, 밖의 파일은 주지 않는다', async () => {
  const top = await mkdtemp(join(tmpdir(), 'borrow-')), dir = join(top, 'dist');
  await mkdir(join(dir, 'tent'), { recursive: true });
  await writeFile(join(top, 'secret.txt'), '밖'); await writeFile(join(dir, 'index.html'), '첫 화면'); await writeFile(join(dir, 'tent', 'index.html'), '텐트'); await writeFile(join(dir, '404.html'), '없음');
  const server = await serve(dir), base = `http://127.0.0.1:${server.address().port}`, get = async path => { const r = await fetch(base + path, { redirect: 'manual' }); return [r.status, r.headers.get('location') ?? await r.text()]; };
  try {
    assert.deepEqual(await get('/'), [200, '첫 화면']); assert.deepEqual(await get('/tent/'), [200, '텐트']); assert.deepEqual(await get('/tent'), [308, '/tent/']);
    assert.deepEqual(await get('/none/'), [404, '없음']); assert.deepEqual(await get('/..%2fsecret.txt'), [404, '없음']); assert.deepEqual(await get('/..%5csecret.txt'), [404, '없음']);
  } finally { server.close(); await rm(top, { recursive: true, force: true }); }
});
