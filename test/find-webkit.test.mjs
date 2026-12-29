import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findWebKit } from '../design/comp/webkit.mjs';

test('환경 변수가 없는 예약 작업에서도 설치된 WebKit을 찾고, 없으면 빈 말을 돌려줍니다', async t => {
  const home = await mkdtemp(join(tmpdir(), 'webkit-')), dir = join(home, 'ms-playwright', 'webkit-2248'), exe = join(dir, 'Playwright.exe');
  t.after(() => rm(home, { recursive: true, force: true }));
  assert.equal(findWebKit({ LOCALAPPDATA: home }), '');
  assert.equal(findWebKit({}), '');
  await mkdir(dir, { recursive: true }); await writeFile(exe, '');
  assert.equal(findWebKit({ LOCALAPPDATA: home }), exe);
  assert.equal(findWebKit({ PLAYWRIGHT_BROWSERS_PATH: join(home, 'ms-playwright') }), exe);
  assert.equal(findWebKit({ PLAYWRIGHT_WEBKIT_EXECUTABLE_PATH: 'x.exe', LOCALAPPDATA: home }), 'x.exe');
});
