import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { build, loadFixture } from '../src/build.mjs';
import { serve } from '../src/serve.mjs';
import { pipeWebKit } from '../design/comp/webkit.mjs';
import { cards } from './cards.mjs';

// 특정 경로의 응답을 멈추거나 천천히 흘려 보내 받기 제한을 시험하는 앞단 서버입니다.
function gate(upstream, rules) {
  const open = new Set();
  const server = createServer((req, res) => {
    const path = new URL(req.url, 'http://x').pathname, rule = rules.get(path);
    if (rule?.stall) {
      open.add(res); res.on('close', () => open.delete(res));
      if (rule.head) { res.writeHead(200, { 'content-type':'application/octet-stream' }); if (rule.head > 1) res.write(Buffer.alloc(rule.head, 65)); }
      return;
    }
    if (rule?.drip) {
      fetch(upstream+req.url).then(async r => {
        const buf = Buffer.from(await r.arrayBuffer()), size = Math.max(1, Math.ceil(buf.length/rule.drip.parts));
        res.writeHead(r.status, { 'content-type':r.headers.get('content-type') || 'application/octet-stream' });
        for (let i = 0; i < buf.length; i += size) {
          if (res.destroyed) return;
          res.write(buf.subarray(i, i+size));
          if (i+size < buf.length) await new Promise(ok => setTimeout(ok, rule.drip.every));
        }
        res.end();
      }).catch(() => res.destroy());
      return;
    }
    fetch(upstream+req.url).then(async r => {
      const buf = Buffer.from(await r.arrayBuffer());
      res.writeHead(r.status, { 'content-type':r.headers.get('content-type') || 'application/octet-stream', 'cache-control':'no-cache' });
      res.end(buf);
    }).catch(() => res.destroy());
  });
  return new Promise(ok => server.listen(0, '127.0.0.1', () => ok({
    port:server.address().port,
    close() { for (const r of open) r.destroy(); server.close(); }
  })));
}

// 그림을 읽는 일은 브라우저 하나로 한 번에 하나씩만 합니다. 여럿을 함께 띄우면 메모리를 많이 씁니다.
test('첫 화면에서 보기 장바구니를 읽으면 표가 붙고, 동네를 바꾸거나 글을 붙여 넣거나 받기에 실패해도 이어집니다', async t => {
  const data = await mkdtemp(join(tmpdir(), 'cart-web-'));
  t.after(() => rm(data, { recursive:true, force:true }));
  await build({ source:await loadFixture(), data, cards, out:join(data, 'sub'), url:'https://example.test/sub', faces:false, log(){} });
  const server = await serve(data); t.after(() => server.close());
  const rules = new Map(), proxy = await gate('http://127.0.0.1:'+server.address().port, rules); t.after(() => proxy.close());
  const b = await pipeWebKit(1), run = b.evaluate; t.after(() => b.close());
  const until = async (what, ms = 40000) => { for (const end = Date.now()+ms; Date.now() < end; await new Promise(r => setTimeout(r, 100))) if (await run(what, 5000).catch(() => false)) return; assert.fail(what+' / '+await run("document.querySelector('.cart').innerText")); };
  const ready = "document.readyState==='complete' && !!document.querySelector('.ways:not([hidden])') && !document.querySelector('.pick')", read = "!document.querySelector('.reading') && !document.querySelector('.save').hidden";
  const now = () => run("({head:document.querySelector('.total').textContent,slips:[...document.querySelectorAll('.slip')].map(a=>new URL(a.href).pathname),inks:document.querySelectorAll('.ink').length,picks:document.querySelectorAll('.picks .asks').length,over:document.documentElement.scrollWidth-innerWidth})");
  const pick = town => run(`(()=>{const s=document.querySelector('.cart select');s.value=[...s.options].find(o=>o.text==='${town}').value;s.dispatchEvent(new Event('change'));return true})()`);
  const url = 'http://127.0.0.1:'+proxy.port+'/sub/', open = (opts = {}) => b.open(url, { width:390, height:844, ready, ...opts });
  const watchNotes = () => run("(()=>{window.notes=[];const el=document.querySelector('.told'),add=()=>{if(notes.at(-1)!==el.textContent)notes.push(el.textContent)};add();new MutationObserver(add).observe(el,{childList:true,characterData:true,subtree:true});return true})()");

  const put = path => run(`fetch('${path}').then(r=>r.blob()).then(f=>{const d=new DataTransfer();d.items.add(new File([f],'a.webp',{type:f.type}));const i=document.querySelector('.go input');i.files=d.files;i.dispatchEvent(new Event('change'));return true})`);

  await open();
  const before = await now();
  assert.ok(before.slips.length > 0 && before.inks === before.slips.length, '읽기 전에도 보기에 표가 붙어 있습니다');
  // 읽는 프로그램을 받지 못하면 까닭과 할 일을 알리고, 다시 하면 단계와 줄 수가 올라가며 이어집니다.
  const model = join(data, 'sub/read/find.onnx.gz'); await rename(model, model+'.off');
  await put('img/cart.webp');
  await until("!document.querySelector('.again').hidden");
  assert.match(await run("document.querySelector('.result').textContent"), /받지 못했습니다.*인터넷 연결을 확인하고 다시 해 보세요/);
  await rename(model+'.off', model);
  await watchNotes();
  await run("document.querySelector('.again').click(),true");
  assert.match(await run("document.querySelector('.result').textContent"), /글자를 읽고 있습니다/, '읽는 동안에도 무엇을 하는지 보입니다');
  await until(read);
  const notes = await run('notes');
  const iGot = notes.findIndex(s => /읽는 프로그램을 받고 있습니다\. \d+%/.test(s));
  const iBoot = notes.findIndex(s => /읽는 프로그램을 켜고 있습니다\./.test(s));
  const iFind = notes.findIndex(s => /글자가 있는 자리를 찾고 있습니다\./.test(s));
  const lineSteps = notes.map(s => /글 (\d+)줄 가운데 (\d+)줄을 읽었습니다\./.exec(s)).filter(Boolean).map(m => [+m[1], +m[2]]);
  assert.ok(iGot >= 0 && iBoot > iGot && iFind > iBoot, '받기, 켜기, 자리 찾기 안내가 차례로 나옵니다: '+notes.join(' | '));
  assert.ok(lineSteps.length >= 3 && lineSteps[0][0] >= 10 && lineSteps.at(-1)[1] > lineSteps[0][1], '줄 수가 올라갑니다: '+notes.join(' | '));
  assert.deepEqual(await now(), before, '브라우저에서 읽은 결과가 미리 붙여 둔 것과 같습니다');
  // 저장하는 그림에는 결과와 표, 누리집 주소가 함께 들어가고 표끼리 겹치지 않습니다.
  await run("(()=>{const fill=CanvasRenderingContext2D.prototype.fillText;window.drawn=[];CanvasRenderingContext2D.prototype.fillText=function(t,x,y){drawn.push([t,Math.round(y)]);return fill.apply(this,arguments)};HTMLAnchorElement.prototype.click=function(){window.saved=this.download};document.querySelector('.save').click();return true})()");
  await until("window.saved");
  const drawn = await run('drawn'), notes2 = drawn.filter(([t]) => t.startsWith('목록에') || t.startsWith('다른 판')).map(([, y]) => y);
  assert.equal(await run('saved'), '빌릴 수 있는 장바구니.jpg');
  assert.equal(drawn[0][0], before.head);
  assert.equal(drawn[1][0], '사기 전에 빌리기  '+url.slice(7, -1));
  assert.equal(notes2.length, before.slips.length);
  assert.ok(notes2.every((y, i) => !i || y-notes2[i-1] >= 100), notes2.join(' '));
  // 캡처를 넣은 뒤에 동네를 바꾸면 아래 선반을 숨기고 새 동네 링크를 두며, 화면이 튀지 않고, 처음 동네로 돌아오면 다시 보입니다.
  await run('scrollTo(0, 80),true');
  const pos0 = await run("({y:scrollY,top:document.querySelector('.cart select').getBoundingClientRect().top})");
  await pick('무안군');
  const muan = await now();
  assert.equal(await run('location.pathname'), '/sub/');
  assert.ok(muan.slips.length > 0 && muan.slips.every(p => p.endsWith('/muan/')), muan.slips.join(' '));
  assert.equal(await run("localStorage.getItem('town')"), '무안군');
  assert.equal(muan.over, 0);
  const switched = await run(`(()=>{
    const a=document.querySelector('.elsewhere a'), r=a?.getBoundingClientRect();
    return {
      scene:document.querySelector('.one.scene')?.offsetHeight??0,
      room:document.querySelector('.room')?.offsetHeight??0,
      text:a?.textContent, href:a ? new URL(a.href).pathname : '',
      h:r?.height??0, y:scrollY, top:document.querySelector('.cart select').getBoundingClientRect().top
    };
  })()`);
  assert.equal(switched.scene, 0, '옛 동네의 첫 장면을 숨깁니다');
  assert.equal(switched.room, 0, '옛 동네의 선반을 숨깁니다');
  assert.equal(switched.text, '무안군에서 빌릴 수 있는 장난감 모두 보기');
  assert.equal(switched.href, '/sub/muan/');
  assert.ok(switched.h >= 43.9, '새 동네 링크의 높이가 충분합니다 '+switched.h);
  assert.ok(Math.abs(switched.y-pos0.y) <= 1 && Math.abs(switched.top-pos0.top) <= 1, '쪽의 높이가 줄어 화면이 튀지 않습니다');
  await pick('서울 관악구');
  assert.equal(await run("document.querySelectorAll('.elsewhere a').length+'|'+document.querySelector('.elsewhere a').textContent"), '1|서울 관악구에서 빌릴 수 있는 장난감 모두 보기');
  await pick('서울시');
  const back = await run("({scene:document.querySelector('.one.scene').offsetHeight,room:document.querySelector('.room').offsetHeight,jump:document.querySelector('.elsewhere')?.offsetHeight??0})");
  assert.ok(back.scene > 0 && back.room > 0 && back.jump === 0, '처음 동네로 돌아오면 아래 부분이 다시 보입니다');
  // 전화로 물어볼 동네를 고르면 쪽을 옮기지 않고, 이 동네에 없는 이름(할리갈리)까지 물어볼 말에 담습니다.
  assert.ok(!before.slips.some(p => p.includes('/halli/')), '서울시에는 할리갈리 표가 없습니다');
  const dial = () => run("({path:location.pathname,h1:document.querySelector('.cart h1').textContent,words:document.querySelector('.dial .words')?.textContent,copy:document.querySelector('.dial [data-copy]')?.dataset.copy,tels:document.querySelectorAll('.dial li a[href^=\"tel:\"]').length,shown:document.querySelector('.dial').offsetHeight>0,save:document.querySelector('.save').hidden,jump:document.querySelector('.elsewhere').offsetHeight&&new URL(document.querySelector('.elsewhere a').href).pathname,town:localStorage.getItem('town'),over:document.documentElement.scrollWidth-innerWidth})");
  await pick('경기 수원시');
  const ask = '튤립 사운드북, 할리갈리, 상어 아일랜드 가운데 지금 빌릴 수 있는 것이 있나요? 회원 가입은 어떻게 하나요?', call = await dial();
  assert.match(call.h1, /빌릴 수 있는지 물어볼 말을 드립니다$/);
  assert.deepEqual({ ...call, h1:0 }, { path:'/sub/', h1:0, words:ask, copy:ask, tels:9, shown:true, save:true, jump:0, town:'서울시', over:0 }, '저장할 표는 없고 동네를 기억하지도 않습니다');
  assert.deepEqual(await run("[...document.querySelectorAll('.slip')].map(a=>[a.className,a.getAttribute('href'),a.target])"), Array(3).fill(['slip ask', '#call', '']));
  await run("document.querySelector('.slip').click(),true");
  assert.deepEqual(await run("[location.hash,document.querySelector('.cart select').selectedOptions[0].text]"), ['', '경기 수원시'], '흰 표를 눌러도 고른 동네가 그대로입니다');
  await pick('그 밖의 동네');
  const any = await dial();
  assert.deepEqual([any.path, any.words, any.tels, any.jump], ['/sub/', ask, 0, 0]);
  await pick('무안군');
  const list = await dial();
  assert.deepEqual([list.shown, list.jump, /노란 표가 붙습니다$/.test(list.h1), (await now()).slips.every(p => p.endsWith('/muan/'))], [false, '/sub/muan/', true, true], '목록이 있는 동네로 돌아오면 노란 표가 붙습니다');
  // 주소로 바로 와도 보기 장바구니에 물어볼 말이 있고, 첫 화면은 이 동네로 넘기지 않습니다.
  await run("localStorage.clear(),true");
  await b.open(url+'else/suwon/', { width:390, height:844, ready });
  assert.equal(await run("document.querySelector('.dial .words').textContent"), ask);
  assert.equal(await run("localStorage.getItem('town')"), null);
  // 새 그림을 읽는 동안에는 앞 그림의 물어볼 말을 숨기고, 다 읽으면 다시 적습니다.
  await run("document.querySelector('.dial .words').textContent='앞의 말',true");
  await put('/sub/img/cart.webp');
  await until("document.querySelector('.dial').hidden && !!document.querySelector('.reading')");
  // 읽는 도중에 동네를 바꿔도 쪽을 옮기지 않아 넣은 그림이 남고, 끝나면 새 동네의 것을 보여 줍니다.
  await pick('경기 양주시');
  await until("!document.querySelector('.reading') && !document.querySelector('.dial').hidden");
  assert.deepEqual(await run("[location.pathname,document.querySelector('.dial .words').textContent,document.querySelectorAll('.dial li').length,/공공데이터포털 2026-08-05/.test(document.querySelector('.dial').textContent)]"), ['/sub/else/suwon/', ask, 3, true]);
  // 앞서 고른 깨진 그림이 늦게 실패해도 그 뒤에 넣은 글의 결과를 덮지 않고, 빈 글을 붙여도 결과가 그대로입니다.
  await run("(()=>{const old=HTMLImageElement.prototype.decode;HTMLImageElement.prototype.decode=()=>new Promise((_,no)=>setTimeout(no,300));const d=new DataTransfer();d.items.add(new File(['x'],'a.png',{type:'image/png'}));const i=document.querySelector('.go input');i.files=d.files;i.dispatchEvent(new Event('change'));HTMLImageElement.prototype.decode=old;const w=document.querySelector('.cart textarea');document.querySelector('.write').click();w.value='도블';document.querySelector('.cart form').requestSubmit();w.value='';w.dispatchEvent(new Event('paste',{bubbles:true}));return true})()");
  await new Promise(ok => setTimeout(ok, 600));
  assert.deepEqual(await run("[document.querySelector('.total').textContent,document.querySelector('.dial .words').textContent]"), ['한 가지를 전화로 물어보세요', '도블 지금 빌릴 수 있나요? 회원 가입은 어떻게 하나요?']);

  // 글을 붙여 넣은 뒤에도 동네 바꾸기와 그 밖의 동네 옮겨 가기가 이어지고, 화면이 튀지 않습니다.
  await run("localStorage.clear(),true");
  await open({ width:1280, height:800 });
  await run("(()=>{document.querySelector('.write').click();document.querySelector('.cart textarea').value='1. 할리갈리 <b>좋아요</b>';document.querySelector('.cart form').requestSubmit();return true})()");
  await until("document.querySelectorAll('.paper a').length===0 && /찾지 못했습니다/.test(document.querySelector('.total').textContent)");
  await run('scrollTo(0, 120),true');
  const desk0 = await run("({y:scrollY,top:document.querySelector('.cart select').getBoundingClientRect().top})");
  await pick('무안군');
  await until("document.querySelectorAll('.paper a').length===1");
  const desk1 = await run("({y:scrollY,top:document.querySelector('.cart select').getBoundingClientRect().top,room:document.querySelector('.room').offsetHeight,jump:document.querySelector('.elsewhere a')?.textContent})");
  assert.equal(desk1.room, 0);
  assert.equal(desk1.jump, '무안군에서 빌릴 수 있는 장난감 모두 보기');
  assert.ok(Math.abs(desk1.y-desk0.y) <= 1 && Math.abs(desk1.top-desk0.top) <= 1, '글을 붙여 넣은 넓은 화면에서도 높이가 줄어 튀지 않습니다');
  assert.deepEqual(await run("[document.querySelector('.paper').textContent,document.querySelectorAll('.paper b').length,document.querySelector('.paper a').textContent]"), ['1. 할리갈리 <b>좋아요</b>', 0, '할리갈리']);
  assert.equal((await now()).over, 0);
  await pick('그 밖의 동네');
  const oneElse = '할리갈리 지금 빌릴 수 있나요? 회원 가입은 어떻게 하나요?';
  assert.deepEqual(await run("[document.querySelector('.words').textContent,document.querySelector('[data-copy]').dataset.copy,document.querySelector('.paper a').className]"), [oneElse, oneElse, 'same ask']);
  // 이름을 모두 담고, 동네 바꾸기 링크를 누르면 새 동네 쪽으로 이동합니다.
  await run("localStorage.clear(),true");
  await open({ width:1280, height:800 });
  const seven = '할리갈리 도블 루핑루이 상어 아일랜드 치킨차차 펭귄 얼음 깨기 꼬치의 달인';
  await run(`(()=>{document.querySelector('.write').click();document.querySelector('.cart textarea').value=${JSON.stringify(seven)};document.querySelector('.cart form').requestSubmit();return true})()`);
  await until("document.querySelectorAll('.paper a').length>=1");
  await pick('무안군');
  await until("document.querySelector('.elsewhere a') && !document.querySelector('.elsewhere').hidden");
  await run("document.querySelector('.elsewhere a').click(),true");
  await until("location.pathname==='/sub/muan/' && document.readyState==='complete'");
  await run("localStorage.clear(),true");
  await open();
  await run(`(()=>{document.querySelector('.write').click();document.querySelector('.cart textarea').value=${JSON.stringify(seven)};document.querySelector('.cart form').requestSubmit();return true})()`);
  await until("document.querySelectorAll('.paper a').length>=1");
  await pick('그 밖의 동네');
  assert.equal(await run("document.querySelector('.words').textContent"), '할리갈리, 도블, 루핑루이, 상어 아일랜드, 치킨차차, 펭귄 얼음 깨기, 꼬치의 달인 가운데 지금 빌릴 수 있는 것이 있나요? 회원 가입은 어떻게 하나요?');
  // 찾은 이름이 없으면 이름 없이 물어볼 말을 드립니다.
  await run("localStorage.clear(),true");
  await open();
  await run("(()=>{document.querySelector('.write').click();document.querySelector('.cart textarea').value='장난감 이름이 없는 글';document.querySelector('.cart form').requestSubmit();return true})()");
  await until("/찾지 못했습니다/.test(document.querySelector('.total').textContent)");
  await pick('그 밖의 동네');
  assert.match(await run("document.querySelector('.words').textContent"), /^지금 빌릴 수 있는 장난감이 있나요\?/);

  // 그림이 아닌 파일을 넣으면 무엇을 고를지 알립니다.
  await open();
  await run("(()=>{const d=new DataTransfer();d.items.add(new File(['x'],'a.png',{type:'image/png'}));const i=document.querySelector('.go input');i.files=d.files;i.dispatchEvent(new Event('change'));return true})()");
  await until("/그림을 열지 못했습니다/.test(document.querySelector('.total').textContent)");

  // 12초 뒤 붙는 「조금 느립니다」는 다음 안내가 와도 끝날 때까지 남아 있다가 끝나면 사라집니다.
  const scaleTimers = "(()=>{const s=window.setTimeout;window.setTimeout=(f,ms,...a)=>s(f,ms===12000?40:ms===30000?350:ms,...a);})()";
  await open({ init:scaleTimers });
  await watchNotes();
  await put('img/cart.webp');
  await until(read);
  const slowNotes = await run('notes');
  const firstSlow = slowNotes.findIndex(s => s.includes('조금 느립니다. 그대로 두면 끝납니다.'));
  assert.ok(firstSlow >= 0 && slowNotes.length > firstSlow+2, '느림 안내 뒤에도 다음 단계 안내가 이어집니다: '+slowNotes.join(' | '));
  for (let i = firstSlow; i < slowNotes.length-1; i++) {
    assert.ok(slowNotes[i].includes('조금 느립니다. 그대로 두면 끝납니다.'), '중간에 느림 안내가 사라지지 않습니다: '+slowNotes[i]);
    assert.equal(slowNotes[i].split('조금 느립니다').length, 2, '느림 안내가 두 번 붙지 않습니다: '+slowNotes[i]);
  }
  assert.ok(!slowNotes.at(-1).includes('조금 느립니다'), '끝나면 느림 안내가 사라집니다');

  // 이름표(names.json)를 받는 동안 바이트가 오지 않으면 멈추고, 조금씩 오고 있으면 기다립니다.
  rules.set('/sub/names.json', { stall:true, head:1 });
  await open({ init:scaleTimers });
  await put('img/cart.webp');
  await until("!document.querySelector('.again').hidden", 10000);
  assert.match(await run("document.querySelector('.result').textContent"), /받지 못했습니다/);
  rules.set('/sub/names.json', { drip:{ parts:4, every:140 } });
  await run("document.querySelector('.again').click(),true");
  await until(read);
  rules.delete('/sub/names.json');

  // 읽는 프로그램 받기가 중간에 끊기면 멈추고, 느려도 조금씩 오면 기다리며, 읽는 단계에는 제한을 걸지 않습니다.
  const readerFile = join(data, 'sub/read/reader.js'), origReader = await readFile(readerFile, 'utf8');
  t.after(() => writeFile(readerFile, origReader).catch(() => {}));
  await writeFile(readerFile, origReader.replace('IDLE = 30000', 'IDLE = 350'));
  rules.set('/sub/read/find.onnx.gz', { stall:true, head:2048 });
  await open();
  await put('img/cart.webp');
  await until("!document.querySelector('.again').hidden", 10000);
  assert.match(await run("document.querySelector('.result').textContent"), /받지 못했습니다/);
  // 140ms마다 조각이 오면 전체 받기가 350ms를 넘겨도 기다리고, 그 뒤 수 초 걸리는 글자 읽기도 끝까지 마칩니다.
  rules.set('/sub/read/find.onnx.gz', { drip:{ parts:5, every:140 } });
  await run("document.querySelector('.again').click(),true");
  await until(read);
  rules.delete('/sub/read/find.onnx.gz');
  // 단추를 누르면 AI의 답을 캡처한 보기를 읽습니다. 이름은 읽었는데 이 동네에 없으면, 캡처를 탓하지 않고 어느 동네에 있는지 적습니다.
  await run("localStorage.clear(),true"); await open();
  await run("document.querySelector('.try').click(),true");
  await until("document.querySelector('.try').hidden && !document.querySelector('.reading') && document.querySelectorAll('.picks .asks').length===2");
  assert.match(await run("document.querySelector('.cart').innerText"), /이름을 \d가지 읽었지만 이 동네 목록에는 없습니다.*할리갈리.*서울 관악구/s);
  await pick('무안군');
  assert.match((await now()).head, /무안군에서 빌릴 수 있습니다$/, '값이 없는 그림에서는 가짓수를 말합니다');
});
