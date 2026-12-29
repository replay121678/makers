import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { build, loadFixture } from '../src/build.mjs';

test('예정 바이트가 900 MB를 넘으면 이전 결과에 쓰기 전에 중단합니다',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'before-write-')), source=await loadFixture();
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const home=join(dir,'index.html');
  await writeFile(home,'직전 판');
  // 큰 파일을 남기지 않고 첫 화면 한 장의 바이트 수만 크게 보고합니다.
  const length=Buffer.byteLength;
  t.mock.method(Buffer,'byteLength', (body,...rest)=>typeof body==='string' && body.includes('<section class="cover">')
    ? 900000001 : length(body,...rest));
  await assert.rejects(build({source,data:join(dir,'data'),out:dir,faces:false,og:false,log(){}}),/900 MB/);
  assert.equal(await readFile(home,'utf8'),'직전 판');
});

test('발행 대기 중에는 반복 HTML과 캐시된 그림을 원래 크기만큼 메모리에 쌓지 않습니다',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'waiting-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const {Output}=await import('../src/output.mjs');
  const files=new Output(), html='글쓴이의 이름'.repeat(2000);
  const path=join(dir,'cache.png'),bytes=Buffer.alloc(32000,7);
  await writeFile(path,bytes);
  files.put('/index.html',html);
  files.put('/og/home.png',bytes,path);
  assert.ok(Map.prototype.get.call(files,'/index.html').packed.length<Buffer.byteLength(html));
  assert.equal(Map.prototype.get.call(files,'/og/home.png').cache,path);
  assert.deepEqual([...files.values()],[html,bytes]);
  assert.deepEqual(await files.read('/og/home.png'),bytes);
  assert.deepEqual([...files.sizes.values()],[Buffer.byteLength(html),bytes.length]);
});
