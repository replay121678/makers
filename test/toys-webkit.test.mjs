import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as wait } from 'node:timers/promises';
import { build, loadFixture } from '../src/build.mjs';
import { serve } from '../src/serve.mjs';
import { areas, readToyLists, toyAnswers, toyCases, toyQuestions } from '../src/toys.mjs';
import { toyPages } from '../src/toy-pages.mjs';
import { questions } from '../src/borrow.mjs';
import { pipeWebKit } from '../design/comp/webkit.mjs';
import { cards } from './cards.mjs';

// 숫자와 단위, 낫표 앞뒤의 조사가 줄바꿈으로 어색하게 갈라지는 자리를 Range.getClientRects로 찾습니다.
const badBreaks = String.raw`(()=>{
  const errors = [], range = document.createRange();
  const seen = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 2 && r.height > 2 && s.visibility !== 'hidden' && s.opacity !== '0'; };
  const lines = r => new Set([...r.getClientRects()].filter(b => b.width > 0 && b.height > 0).map(b => Math.round(b.top / 3)));
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; n = walk.nextNode(); ) {
    const el = n.parentElement;
    if (!el || !seen(el)) continue;
    for (const m of n.data.matchAll(/\d[\d,.]*(?:\s?(?:만|천))?\s?(?:초|분|시|일|주|월|년|세|살|박|개|곳|가지|번|번째|명|줄|권|종|원|세트|층|동|호|등|위|단계|회|인치|대|MB|KB|GB|km|cm|mm|m|%)/g)) {
      range.setStart(n, m.index);
      range.setEnd(n, m.index + m[0].length);
      if (lines(range).size > 1) errors.push('단위 갈라짐 ' + m[0]);
    }
    if (el.closest('.asked small:not(.note)')) {
      for (const m of n.data.matchAll(/\S+/g)) {
        range.setStart(n, m.index);
        range.setEnd(n, m.index + m[0].length);
        if (lines(range).size > 1) errors.push('꼬리말 갈라짐 ' + m[0]);
      }
      const chip = el.closest('small').querySelector('.chip');
      if (chip && n.data.trim()) {
        range.selectNodeContents(n);
        const nr = [...range.getClientRects()].filter(b => b.width > 0 && b.height > 0);
        if (nr.length && Math.abs(nr[0].top - chip.getBoundingClientRect().top) > 8) errors.push('표와 수 갈라짐 ' + n.data.trim());
      }
    }
    if (n.previousSibling && !el.closest('h1') && /^[」)\].,?!]|^(?:의|은|는|이|가|을|를|에|에서|과|와|도|만|로|으로|부터|까지)/.test(n.data)) {
      const prev = document.createRange();
      prev.selectNodeContents(n.previousSibling);
      const pr = [...prev.getClientRects()].filter(b => b.width > 0 && b.height > 0);
      range.setStart(n, 0);
      range.setEnd(n, 1);
      const cr = [...range.getClientRects()].filter(b => b.width > 0 && b.height > 0);
      if (pr.length && cr.length && Math.round(cr[0].top / 3) > Math.round(pr.at(-1).top / 3)) errors.push('뒤따른 글자 떨어짐 ' + n.data.slice(0, 10));
    }
    if (n.nextSibling && !el.closest('h1') && /[「(\[]$/.test(n.data)) {
      range.setStart(n, n.data.length - 1);
      range.setEnd(n, n.data.length);
      const cr = [...range.getClientRects()].filter(b => b.width > 0 && b.height > 0);
      const next = document.createRange();
      next.selectNodeContents(n.nextSibling);
      const nr = [...next.getClientRects()].filter(b => b.width > 0 && b.height > 0);
      if (cr.length && nr.length && Math.round(nr[0].top / 3) > Math.round(cr[0].top / 3)) errors.push('여는 낫표 떨어짐 ' + n.data.slice(-6));
    }
  }
  return errors;
})()`;

// 가로로 넘치는 것, 너무 작은 누를 자리, 화면 밖으로 나간 것, 잘린 이름, 서로 겹친 표를 찾습니다.
const audit = `(()=>{
  const errors = [], seen = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width && r.height && s.visibility !== 'hidden' && s.opacity !== '0'; };
  if (document.documentElement.scrollWidth > innerWidth) errors.push('가로 넘침 '+document.documentElement.scrollWidth);
  for (const e of document.querySelectorAll('a,button,select')) {
    if (!seen(e)) continue;
    const r = e.getBoundingClientRect(), inText = e.closest('footer,small,p,.asked,.names');
    if (r.left < -.5 || r.right > innerWidth+.5) errors.push('화면 밖 '+e.textContent.slice(0,30));
    if (!inText && (r.width < 43.9 || r.height < 43.9)) errors.push('작은 자리 '+Math.round(r.width)+'x'+Math.round(r.height)+' '+e.textContent.trim().slice(0,30));
    if (inText && r.height < 23.9) errors.push('작은 글 링크 '+Math.round(r.height)+' '+e.textContent.trim().slice(0,30));
  }
  for (const e of document.querySelectorAll('.tag b,.ticket h2,.ticket dd,h1 span')) if (seen(e) && e.scrollWidth > e.clientWidth+1 && getComputedStyle(e).display !== 'inline') errors.push('잘림 '+e.textContent.slice(0,30));
  const tags = [...document.querySelectorAll('.shelf .tag')].filter(seen).map(e => [e, e.getBoundingClientRect()]);
  const pics = [...document.querySelectorAll('.shelf .box img')].filter(seen).map(e => [e, e.getBoundingClientRect()]);
  // 널에 새긴 글은 널 밖으로 나오지 않고, 장난감과 카드는 칸 안에 있습니다.
  for (const e of document.querySelectorAll('.niche li')) if (e.scrollHeight > e.clientHeight+1 || e.scrollWidth > e.clientWidth+1) errors.push('널 밖의 글 '+e.innerText.slice(0,30));
  for (const f of document.querySelectorAll('.niche')) { const b = f.getBoundingClientRect(); for (const e of f.querySelectorAll('img,.card,li')) { if (!seen(e)) continue; const r = e.getBoundingClientRect(); if (r.left < b.left || r.right > b.right || r.top < b.top) errors.push('칸 밖 '+e.className+' '+Math.round(r.top-b.top)); } }
  tags.forEach(([a, p], i) => { for (const [b, q] of [...tags.slice(i+1), ...pics]) if (p.left < q.right-1 && q.left < p.right-1 && p.top < q.bottom-1 && q.top < p.bottom-1) errors.push('겹침 '+a.innerText.slice(0,20)); });
  return errors;
})()`;

test('장난감 모든 쪽을 두 너비로 열어도 넘치거나 겹치지 않고, 동네와 장난감을 고르면 그 쪽으로 갑니다', async t => {
  const data = await mkdtemp(join(tmpdir(),'toys-web-'));
  t.after(() => rm(data,{recursive:true,force:true}));
  const { files } = await build({source:await loadFixture(),data,cards,out:join(data,'sub'),url:'https://example.test/sub',faces:false,log(){}});
  const server = await serve(data); t.after(() => server.close());
  const base = 'http://127.0.0.1:'+server.address().port+'/sub', b = await pipeWebKit(1), run = b.evaluate;
  t.after(() => b.close());
  const open = (path, width = 390, noJS = false, by = b) => by.open(base+path,{width,height:width === 390 ? 844 : 800,noJS,
    // 표가 크게 나타났다가 붙는 움직임은 끄고 붙은 자리를 잽니다. 캡처를 고르는 단추는 스크립트가 켜므로 그때까지 기다립니다.
    init:"addEventListener('DOMContentLoaded',()=>document.head.insertAdjacentHTML('beforeend','<style>.slip,.ink{animation:none!important}</style>'))",
    // 글꼴이 바뀌는 도중에 재면 한 줄의 숫자와 한글이 다른 높이로 잡힙니다.
    ready:"document.readyState==='complete' && !!document.querySelector('h1')"+(noJS ? " && !document.getAnimations().length && performance.now()>1200" : " && document.fonts.status==='loaded' && !document.querySelector('.pick') && !document.querySelector('.ways[hidden]')")});
  const tool = new RegExp('^/(tools|'+Object.keys(questions).join('|')+')/');
  const pages = [...files.keys()].filter(p => p.endsWith('/index.html') && !tool.test(p)).map(p => p.slice(0,-10));
  assert.equal(pages.length, 122);
  const wrong = new Map();
  // 두 너비를 브라우저 둘로 함께 봅니다. 차례로 보면 PC가 바쁠 때 한 파일의 시간 한도에 가까워집니다.
  const wide = await pipeWebKit(1); t.after(() => wide.close());
  await Promise.all([[390, b], [1280, wide]].map(async ([width, by]) => { for (const path of pages) {
    await open(path, width, false, by);
    for (const e of await by.evaluate(audit)) if (!wrong.has(width+' '+e)) wrong.set(width+' '+e, path);
    if (width === 390) for (const e of await by.evaluate(badBreaks)) if (!wrong.has(width+' '+e)) wrong.set(width+' '+e, path);
  } }));
  // 작은 전화기에서도 넘치지 않고 숫자와 단위, 낫표 앞뒤가 어색하게 갈라지지 않습니다. 시험 자료의 이름은 짧으므로 실제 목록에서 가장 긴 이름을 넣어 봅니다.
  for (const width of [360,320]) for (const path of ['/','/seoul-gwanak/','/muan/','/halli/','/halli/muan/','/tulip/seoul/','/mobile/','/mobile/daegu-dong/','/leap/','/how/','/else/','/else/suwon/','/ask/all/','/ask/family/']) {
    // 앞에서 본 동네를 기억하고 있으면 첫 화면이 그 동네로 넘어가는 도중에 재게 됩니다.
    if (path === '/') await run("localStorage.removeItem('town'),true");
    await open(path, width);
    for (const e of await run(badBreaks)) if (!wrong.has(width+' '+e)) wrong.set(width+' '+e, path);
    await run("(()=>{for(const e of document.querySelectorAll('.names li>:is(a,span)'))e.textContent='블루래빗 아기 사운드북 3종 세트 잘먹겠습니다 치카치카 안녕 잘자요';return true})()");
    for (const e of await run(audit)) if (!wrong.has(width+' '+e)) wrong.set(width+' '+e, path);
  }
  assert.deepEqual([...wrong], []);
  for (const width of [390,1280]) for (const path of ['/','/muan/','/halli/','/halli/muan/','/how/']) {
    await open(path, width, true);
    assert.deepEqual(await run(audit), [], path+' '+width+' 스크립트 없이');
    if (path !== '/how/') assert.equal(await run("document.querySelectorAll('#towns a').length && !!document.querySelector('#towns a').offsetHeight"), true, '스크립트가 없으면 동네를 링크로 고릅니다');
  }
  // 첫 화면에서 바로 빌릴 수 있는 물건이 보입니다.
  for (const width of [390,1280]) for (const a of areas) {
    await open(`/${a.slug}/`, width);
    const [tags, broken] = await run(`[[...document.querySelectorAll('.slip')].filter(e=>{const r=e.getBoundingClientRect();return r.bottom<=innerHeight && r.left>=0 && r.right<=innerWidth}).length,
      [...document.querySelectorAll('figure img,.shelf img')].filter(i=>i.getBoundingClientRect().top<innerHeight && !i.naturalWidth).length]`);
    const have = /class="slip"/.test(files.get(`/${a.slug}/index.html`));
    assert.equal(tags > 0, have, a.name+' '+width+' 첫 화면에 빌리는 곳으로 가는 표가 온전히 보여야 합니다');
    assert.equal(broken, 0, a.name);
  }
  const change = async (label, value, dest) => {
    await run(`(()=>{const s=document.querySelector('select[aria-label="${label} 고르기"]');s.value=[...s.options].find(o=>o.text==='${value}').value;s.dispatchEvent(new Event('change'));return true})()`);
    for (let i = 0; i < 100; i++) {
      if (await run(`location.pathname+location.hash==='/sub${dest}' && document.readyState==='complete'`, 8000).catch(() => false)) return;
      await wait(50);
    }
    assert.fail(dest);
  };
  // 새 답이 열흘 넘게 오지 않은 때와 제때 온 때를 견줍니다.
  const day = n => new Date(Date.now()-n*864e5).toISOString().slice(0,10), home = files.get('/index.html');
  for (const [n, shown] of [[3,false],[9,false],[12,true]]) {
    await writeFile(join(data,'sub','late'+n+'.html'), home.replace(/(id="late" data-week=")[^"]+/, '$1'+day(n)));
    await open('/late'+n+'.html');
    assert.equal(await run("!!document.querySelector('#late').offsetHeight"), shown, n+'일 지난 답');
    if (shown) assert.ok(await run("document.querySelector('#late').getBoundingClientRect().bottom<=document.querySelector('h1').getBoundingClientRect().top"), '늦었다는 알림은 제목 위에 보입니다');
  }
  // 표에서 갈 날을 고르면 빌리는 날과 반납할 날이 달력 파일에 들어갑니다. 쉬는 날은 고를 수 없습니다.
  await open('/halli/seoul-gwanak/');
  const plan = await run(`(()=>{
    const p=document.querySelector('.plan'),i=p.querySelector('input'),b=p.querySelector('button'),say=()=>p.querySelector('p').textContent,out={};
    const set=v=>{i.value=v;i.dispatchEvent(new Event('input'))};
    out.first=new Date(i.value+'T00:00').getDay(); out.later=i.value>new Date().toISOString().slice(0,10);
    set('2027-03-08'); out.monday=[b.disabled,say()];
    set(''); out.none=[b.disabled,say()];
    set('2027-02-20'); out.open=[b.disabled,say()];
    window.Blob=class{constructor([text]){out.text=text}}; URL.createObjectURL=()=>'about:blank#ics'; HTMLAnchorElement.prototype.click=function(){out.name=this.download};
    b.click(); out.made=say(); return out})()`);
  assert.ok([2,3,4,5,6].includes(plan.first) && plan.later, '처음 날은 문을 여는 다음 날입니다');
  assert.deepEqual(plan.monday, [true, '월요일에는 문을 열지 않습니다. 다른 날을 골라 주세요.']);
  assert.deepEqual(plan.none, [true, '갈 날을 골라 주세요.']);
  assert.equal(plan.open[0], false);
  assert.match(plan.open[1], /14일 뒤인 3월 6일에 반납할/);
  assert.match(plan.made, /2월 20일에 빌리고 3월 6일에 반납하는 일정이/);
  assert.deepEqual([...plan.text.matchAll(/DTSTART;VALUE=DATE:(\d+)/g)].map(m => m[1]), ['20270220','20270306'], '달을 넘겨도 14일 뒤입니다');
  assert.ok(plan.text.split('\r\n').every(l => Buffer.byteLength(l) <= 75), '달력 파일의 줄 길이');
  const ics = plan.text.replaceAll('\r\n ', '');
  assert.match(ics, /SUMMARY:할리갈리 빌리러 가기\r\n/);
  assert.match(ics, /SUMMARY:할리갈리 반납하기\r\n/);
  assert.match(ics, /LOCATION:서울 관악구 남부순환로 1491\\, 2층\r\n/);
  assert.match(ics, /전화|연회비 1만 원/);
  assert.equal((ics.match(/BEGIN:/g)).length, (ics.match(/END:/g)).length);
  assert.equal(plan.name, '할리갈리 빌리기.ics');
  // 달력에 넣은 날은 선반의 맨 위에 남은 날과 함께 나오고, 지나거나 지우면 사라집니다.
  const from = n => { const d = new Date(Date.now()+n*864e5); return [d.getFullYear(),d.getMonth()+1,d.getDate()].map(x => String(x).padStart(2,'0')).join('-'); };
  const stored = await run("JSON.parse(localStorage.getItem('plans')).map(p=>[p.item,p.url,p.go,p.back])");
  assert.deepEqual(stored, [['할리갈리','/sub/halli/seoul-gwanak/','2027-02-20','2027-03-06']]);
  await run(`localStorage.setItem('plans',${JSON.stringify(JSON.stringify([
    { item:'할리갈리', url:'/sub/halli/seoul-gwanak/', go:from(3), back:from(17) }, { item:'도블', url:'/sub/dobble/seoul-gwanak/', go:from(-5), back:from(9) },
    { item:'젠가', url:'/sub/jenga/', go:from(-30), back:from(-16) }]))}),true`);
  await open('/seoul-gwanak/');
  assert.deepEqual(await run(audit), []);
  const mine = await run("[...document.querySelectorAll('.mine')].map(e=>e.textContent)");
  assert.equal(mine.length, 2);
  assert.match(mine.join('\n'), /할리갈리 빌리러 가는 날은 \d+월 \d+일이고, 3일 남았습니다/);
  assert.match(mine.join('\n'), /도블 반납하는 날은 \d+월 \d+일이고, 9일 남았습니다/);
  assert.equal(await run("document.querySelector('.mine button').click(),document.querySelectorAll('.mine').length+JSON.parse(localStorage.getItem('plans')).length"), 2);
  await run('localStorage.clear(),true');
  // 한 번 고른 동네는 다음에 첫 화면으로 와도 그대로입니다. 고르기의 갈래는 빌릴 수 있는 사람으로 나뉩니다.
  await open('/halli/seoul-gwanak/');
  assert.deepEqual(await run("[...document.querySelectorAll('select[aria-label^=\"동네\"] optgroup')].map(g=>g.label)"), ['빌려주는 곳','목록에 없는 곳','목록이 없는 곳']);
  await open('/jinan/');
  await run("location.assign(document.querySelector('header a').href),true");
  for (let i = 0; i < 100 && !await run("location.pathname==='/sub/jinan/' && document.readyState==='complete' && !document.querySelector('.pick')").catch(() => false); i++) await wait(50);
  assert.deepEqual(await run("[location.pathname,...[...document.querySelectorAll('.cart select optgroup')].map(g=>g.label)]"), ['/sub/jinan/','취학 전 아이가 있는 집','초등학생이 있는 집도','전화로 물어볼 곳']);
  await run("localStorage.clear(),true");
  const missing = "[...document.querySelectorAll('.miss')].filter(e=>e.offsetHeight).map(e=>e.id)";
  await open('/');
  await change('동네','무안군','/muan/');
  await open('/louie/');
  assert.deepEqual(await run(missing), [], '동네를 고르기 전에는 없다고 말하지 않습니다');
  await change('동네','서울 관악구','/louie/seoul-gwanak/');
  await open('/louie/seoul-gwanak/');
  await change('동네','무안군','/louie/#muan');
  await open('/louie/#muan');
  assert.deepEqual(await run(missing), ['muan'], '고른 동네의 말만 보입니다');
  assert.ok(await run("document.querySelectorAll('#muan .on').length>0"));
  // 첫 화면과 동네 쪽에서 구역 차례가 위에서부터 캡처, 첫 장면, 사실, 용산구 칠판, 선반 순으로 놓입니다.
  for (const path of ['/', '/muan/']) {
    await open(path, 390);
    const tops = await run("['.cart','.scene','.fact','.turns','.room'].map(s=>Math.round(document.querySelector(s).getBoundingClientRect().top+scrollY))");
    assert.ok(tops.every((y, i) => !i || y > tops[i - 1]), path + ' 구역 높이 차례: ' + tops.join(','));
  }
  // 용산구 칠판에 일곱 가지(1,499번, 바를 정 자 302개)가 모두 올라와도 전화기에서 900px 안에 들어오고, 영상 쪽의 초 표시도 꺾이지 않습니다.
  const lists = await readToyLists(), json = async name => JSON.parse(await readFile('loans/' + name, 'utf8'));
  const say = (name, model_id = 'openai/gpt-test') => ({ model_id, status:'ok', response_text:name + ' 추천합니다.', entities:[{ name, rank:1 }] });
  const full = toyCases([toyAnswers([
    { question:{ slug:toyQuestions.school, text:'초등학생이랑 하기 좋은 보드게임 추천해 줘' }, responses:[say('할리갈리 컵스')] },
    { question:{ slug:toyQuestions.five, text:'5세 아이랑 하기 좋은 보드게임 뭐 있어?' }, responses:[say('징고'), say('루핑루이', 'google/gemini-test')] },
    { question:{ slug:toyQuestions.family, text:'아이와 가족이 함께 즐기기 좋은 보드게임은?' }, responses:[say('치킨차차')] },
    { question:{ slug:toyQuestions.sound, text:'아기 사운드북 인기 있는 거 추천해 줘' }, responses:[say('타이니 러브 모빌'), say('코니스 에듀테이블', 'google/gemini-test'), say('립프로그 100 워드북', 'anthropic/claude-test')] },
  ], '2026-12-27')], lists);
  const syn = new Map(), rebase = html => html.replace(/(\s(?:href|src|poster|data-src)=")\/(?!\/)/g, '$1/sub/');
  toyPages({ url:'https://example.test/sub', version:'x', csp:'', test:true }, {
    ...full, libraries:await json('libraries.json'), fact:await json('fact.json'), near:await json('near.json'), week:'2026-12-27',
    film:{ week:'2026-12-27', scenes:[
      ['0초', '장바구니를 캡처해 넣으면 빌릴 수 있는 것에 노란 표가 붙습니다', '/'],
      ['33초', '서울 관악구 장난감도서관에서 할리갈리를 빌리는 방법과 대여 상태 보기', '/halli/seoul-gwanak/'],
      ['52초', '빌리러 갈 날과 반납할 날을 달력에 넣기', '/halli/seoul-gwanak/'],
    ] },
  }, (p, h) => syn.set(p, rebase(h)));
  await writeFile(join(data, 'sub', 'full-turns.html'), syn.get('/'));
  await writeFile(join(data, 'sub', 'film-check.html'), syn.get('/film/'));
  for (const width of [320, 360, 390]) {
    await open('/full-turns.html', width);
    assert.deepEqual(await run(audit), [], '일곱 가지 칠판 ' + width);
    assert.deepEqual(await run(badBreaks), [], '일곱 가지 칠판 줄바꿈 ' + width);
    const board = await run(`(()=>{
      const t = document.querySelector('.turns'), marks = [...t.querySelectorAll('.tally i')];
      const fonts = [...t.querySelectorAll('li b,li small,li strong')].map(e => parseFloat(getComputedStyle(e).fontSize));
      const boxes = marks.map(m => { const r = m.getBoundingClientRect(); return Math.min(r.width, r.height); });
      return { h:Math.round(t.getBoundingClientRect().height), count:marks.length, minMark:Math.min(...boxes), minFont:Math.min(...fonts) };
    })()`);
    assert.equal(board.count, 302, width + ' 바를 정 자 개수');
    assert.ok(board.h <= 900, width + ' 칠판 높이 ' + board.h);
    assert.ok(board.minMark >= 11, width + ' 바를 정 자 크기 ' + board.minMark);
    assert.ok(board.minFont >= 15, width + ' 이름과 숫자 글자 크기 ' + board.minFont);
    await open('/film-check.html', width);
    assert.deepEqual(await run(audit), [], '영상 쪽 ' + width);
    assert.deepEqual(await run(badBreaks), [], '영상 쪽 줄바꿈 ' + width);
  }
});
