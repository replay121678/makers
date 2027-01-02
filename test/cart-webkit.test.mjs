import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { build, loadFixture } from '../src/build.mjs';
import { serve } from '../src/serve.mjs';
import { pipeWebKit } from '../design/comp/webkit.mjs';
import { cards } from './cards.mjs';

// 그림을 읽는 일은 브라우저 하나로 한 번에 하나씩만 합니다. 여럿을 함께 띄우면 메모리를 많이 씁니다.
test('첫 화면에서 보기 장바구니를 읽으면 표가 붙고, 동네를 바꾸거나 글을 붙여 넣거나 받기에 실패해도 이어집니다', async t => {
  const data = await mkdtemp(join(tmpdir(), 'cart-web-'));
  t.after(() => rm(data, { recursive:true, force:true }));
  await build({ source:await loadFixture(), data, cards, out:join(data, 'sub'), url:'https://example.test/sub', faces:false, log(){} });
  const server = await serve(data); t.after(() => server.close());
  const b = await pipeWebKit(1), run = b.evaluate; t.after(() => b.close());
  const until = async (what, ms = 40000) => { for (const end = Date.now()+ms; Date.now() < end; await new Promise(r => setTimeout(r, 100))) if (await run(what).catch(() => false)) return; assert.fail(what+' / '+await run("document.querySelector('.cart').innerText")); };
  const ready = "document.readyState==='complete' && !document.querySelector('.ways').hidden && !document.querySelector('.pick')", read = "!document.querySelector('.reading') && !document.querySelector('.save').hidden";
  const now = () => run("({head:document.querySelector('.total').textContent,slips:[...document.querySelectorAll('.slip')].map(a=>new URL(a.href).pathname),inks:document.querySelectorAll('.ink').length,picks:document.querySelectorAll('.picks .asks').length,over:document.documentElement.scrollWidth-innerWidth})");
  const pick = town => run(`(()=>{const s=document.querySelector('.cart select');s.value=[...s.options].find(o=>o.text==='${town}').value;s.dispatchEvent(new Event('change'));return true})()`);
  const url = 'http://127.0.0.1:'+server.address().port+'/sub/', open = () => b.open(url, { width:390, height:844, ready });

  await open();
  const before = await now();
  assert.ok(before.slips.length > 0 && before.inks === before.slips.length, '읽기 전에도 보기에 표가 붙어 있습니다');
  // 읽는 프로그램을 받지 못하면 까닭과 할 일을 알리고, 다시 하면 이어집니다.
  const model = join(data, 'sub/read/find.onnx.gz'); await rename(model, model+'.off');
  await run("document.querySelector('.try').click(),true");
  await until("!document.querySelector('.again').hidden");
  assert.match(await run("document.querySelector('.result').textContent"), /받지 못했습니다.*인터넷 연결을 확인하고 다시 해 보세요/);
  await rename(model+'.off', model);
  await run("document.querySelector('.again').click(),true");
  assert.match(await run("document.querySelector('.result').textContent"), /글자를 읽고 있습니다/, '읽는 동안에도 무엇을 하는지 보입니다');
  await until(read);
  assert.deepEqual(await now(), before, '브라우저에서 읽은 결과가 미리 붙여 둔 것과 같습니다');
  // 저장하는 그림에는 결과와 표, 누리집 주소가 함께 들어가고 표끼리 겹치지 않습니다.
  await run("(()=>{const fill=CanvasRenderingContext2D.prototype.fillText;window.drawn=[];CanvasRenderingContext2D.prototype.fillText=function(t,x,y){drawn.push([t,Math.round(y)]);return fill.apply(this,arguments)};HTMLAnchorElement.prototype.click=function(){window.saved=this.download};document.querySelector('.save').click();return true})()");
  await until("window.saved");
  const drawn = await run('drawn'), notes = drawn.filter(([t]) => t.startsWith('목록에') || t.startsWith('다른 판')).map(([, y]) => y);
  assert.equal(await run('saved'), '빌릴 수 있는 장바구니.jpg');
  assert.equal(drawn[0][0], before.head);
  assert.equal(drawn[1][0], '사기 전에 빌리기  '+url.slice(7, -1));
  assert.equal(notes.length, before.slips.length);
  assert.ok(notes.every((y, i) => !i || y-notes[i-1] >= 100), notes.join(' '));
  // 캡처를 넣은 뒤에 동네를 바꾸면 쪽을 옮기지 않고 그 동네의 표로 바꿉니다.
  await pick('무안군');
  const muan = await now();
  assert.equal(await run('location.pathname'), '/sub/');
  assert.ok(muan.slips.length > 0 && muan.slips.every(p => p.endsWith('/muan/')), muan.slips.join(' '));
  assert.equal(await run("localStorage.getItem('town')"), '무안군');
  assert.equal(muan.over, 0);
  // 글을 붙여 넣으면 읽는 프로그램 없이 바로 찾습니다.
  await run("(()=>{document.querySelector('.write').click();document.querySelector('.cart textarea').value='1. 할리갈리 <b>좋아요</b>';document.querySelector('.cart form').requestSubmit();return true})()");
  await until("document.querySelectorAll('.paper a').length===1");
  assert.deepEqual(await run("[document.querySelector('.paper').textContent,document.querySelectorAll('.paper b').length,document.querySelector('.paper a').textContent]"), ['1. 할리갈리 <b>좋아요</b>', 0, '할리갈리']);
  assert.equal((await now()).over, 0);
  // 그림이 아닌 파일을 넣으면 무엇을 고를지 알립니다.
  await run("(()=>{const d=new DataTransfer();d.items.add(new File(['x'],'a.png',{type:'image/png'}));const i=document.querySelector('.go input');i.files=d.files;i.dispatchEvent(new Event('change'));return true})()");
  await until("/그림을 열지 못했습니다/.test(document.querySelector('.total').textContent)");
});
