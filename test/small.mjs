// node test/small.mjs — 수만 개의 파일을 쓰므로 매일 배포하기 전의 단위 시험과 따로 돌립니다.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { build } from '../src/build.mjs';
import { jobOf } from '../src/people.mjs';
import { growing } from './many.mjs';

const data = await mkdtemp(join(tmpdir(),'makers-size-')), out = join(data,'site');
const published = new Set();

async function measure(weeks) {
  const source = growing(weeks);
  const start = performance.now();
  const {size,art,files,show,written} = await build({out,source,data,max:Infinity,og:true,url:'https://example.test/makers',log(){}});
  const seconds = (performance.now()-start)/1000;
  const writers = [...show.people.values()].filter(p=>jobOf(p.job).solo).length;
  const roles = new Set([...show.people.values()].filter(p=>!jobOf(p.job).solo).map(p=>p.job));
  const images = [...files.keys()].filter(k=>k.startsWith('/og/'));
  const average = size.folders['/og/']/images.length;
  console.log(JSON.stringify({weeks,seconds,questions:show.films.size,writers,others:show.people.size-writers,
    roles:roles.size,images:images.length,average,art,written,...size}));
  assert.deepEqual([show.films.size,writers,show.people.size-writers],[1100,5000*weeks,8000*weeks]);
  assert.equal(size.files,files.size);
  assert.ok(![...files.keys()].some(k=>k.startsWith('/print/')));
  assert.equal(images.filter(k=>k.startsWith('/og/p/')).length,writers);
  assert.equal(images.filter(k=>k.startsWith('/og/q/')).length,1100);
  assert.equal(images.filter(k=>k.startsWith('/og/role/')).length,roles.size);
  for (const key of images) {
    const bytes = files.get(key);
    assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20),bytes[24],bytes[25]],[1200,630,4,3],key);
  }
  for (const path of published) assert.ok(files.has(path),path);
  for (const path of files.keys()) if (path.endsWith('/index.html')) published.add(path);
  return {bytes:size.bytes,average,seconds,art,written};
}

try {
  const first = await measure(1);
  const again = await measure(1);
  const third = await measure(3);
  assert.deepEqual([again.bytes,again.art.rendered,again.art.seeds,again.art.wall,again.written],[first.bytes,0,0,0,0]);
  assert.ok(first.bytes<400_000_000 && first.seconds<360 && again.seconds<90);
  assert.ok(first.average<45_000 && third.average<45_000);
} finally {
  if (resolve(data)===resolve(tmpdir(),data.split(/[\\/]/).at(-1))) await rm(data,{recursive:true,force:true});
}
