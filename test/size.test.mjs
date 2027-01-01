import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { checkSize, measureSite } from '../src/size.mjs';

async function folder(t) {
  const dir = await mkdtemp(join(tmpdir(),'borrow-size-test-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  return dir;
}

test('디스크의 모든 파일을 세고 700 MB 초과 경고, 900 MB 초과 중단을 구별합니다',async t=>{
  const dir = await folder(t);
  await mkdir(join(dir,'drill/a'),{recursive:true});
  await writeFile(join(dir,'drill/a/index.html'),'한글');
  await writeFile(join(dir,'.nojekyll'),'1');
  assert.deepEqual(await measureSite(dir),{files:2,bytes:7,folders:{'/drill/':6,'/':1}});
  const warnings = [];
  const check = n=>checkSize(new Map([['/drill/',200_000_000],['/og/',n-200_000_000]]),m=>warnings.push(m));
  assert.equal(check(700_000_000),700_000_000);
  assert.equal(warnings.length,0);
  assert.equal(check(700_000_001),700_000_001);
  assert.equal(check(900_000_000),900_000_000);
  assert.equal(warnings.length,2);
  assert.match(warnings[0],/경고.*700000001바이트/);
  assert.throws(()=>check(900_000_001),/900 MB.*\n\/og\/.*700000001바이트.*\n\/drill\/.*200000000바이트/);
  const deploy = await readFile('tools/deploy.mjs','utf8');
  assert.match(deploy,/await measureSite\(dist\);[^]*git\('add'[^]*'push'/);
});
