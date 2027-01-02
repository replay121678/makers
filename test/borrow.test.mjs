import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, loadFixture, plan } from '../src/build.mjs';
import { closed } from '../src/ko.mjs';
import { unsign, borrowCases, borrowQuestions, borrowSentence, questions, sameProduct } from '../src/borrow.mjs';
import { areas, csvRows, placesFor, readLoans } from '../src/loans.mjs';
import { borrowPages } from '../src/borrow-page.mjs';
import { cards } from './cards.mjs';

test('권하지 않는 대여와 상표는 건너뛰고 긍정하는 한 문장만 따옵니다', () => {
  for (const line of ['빌리빈 20인치 캐리어입니다.', '빌리프도 있습니다.', '드릴을 빌리지 마세요.',
    '렌탈은 비추천입니다.', '빌려 쓰지 않는 것이 좋습니다.', '대여는 추천하지 않아요.',
    '대여할 수 없습니다.', '대여가 불가능합니다.', '빌릴 필요가 없어요.', '빌리는 것보다 사세요.',
    '드릴을 빌릴 생각은 하지 마세요.', '빌릴 만한 곳이 없어요.', '필요할 때만 빌리면 안 됩니다.',
    '대여하지 않는 편을 권합니다.', '렌트카를 이용하세요.', '드릴을 빌려 쓰기 어렵습니다.']) {
    assert.equal(borrowSentence(line),undefined,line);
  }
  for (const line of ['주민센터에서 빌려보세요!', '단기 렌털도 고려해 보세요.', '2.5kg 드릴도 대여할 수 있습니다.',
    '가까운 도서관에 대여를 문의하세요.', '가끔 쓴다면 빌리는 게 좋습니다.', '주민센터에서 빌릴 수 있어요.',
    '동네 공구도서관에서 대여하세요.', '필요할 때 빌려 쓰면 살 필요가 없습니다.', '한두 번이면 렌탈도 괜찮아요.']) {
    assert.equal(borrowSentence('빌리빈은 어떤가요? 대여하지 마세요.\n- '+line+' 다른 문장은 제외합니다.'),line);
  }
});

test('모델명 전체나 구체적인 물품명으로 대조하고 용량, 제조사와 모델 앞부분은 제외합니다', () => {
  const matches = (kind,name,product) => sameProduct({kind,name},product);
  assert.equal(matches('beam','빔프로젝터(미니)(LG/PF610P)','LG 시네빔 pf-610p'),'PF610P');
  assert.equal(matches('drill','진동드릴 GSB-13RE','보쉬 GSB 13 RE'),'GSB13RE');
  assert.equal(matches('drill','충전드릴 DCD780M2(18V)','디월트 DCD780M2'),'DCD780M2');
  assert.equal(matches('grill','스토브(버너,불판)올인원 구이바다','구이 바다 M'),'구이바다');
  for (const entity of ['LG','LG 시네빔','PF610','XPF610P','PF610PA','PF610P-2','LG PF510Q']) {
    assert.ok(!matches('beam','빔프로젝터(미니)(LG/PF610P)',entity),entity);
  }
  assert.ok(!matches('case','샘소나이트 캐리어 28인치','샘소나이트 신형 28인치'));
  assert.ok(!matches('tent','텐트(코베아 아이거)','코베아 몬타나'));
  assert.ok(!matches('tent','텐트(4인용 터널형)','다른 브랜드 4인용 터널형'));
  assert.ok(!matches('drill','충전드릴 보쉬 18V','보쉬 GSR 18V-60C'));
  assert.ok(!matches('drill','충전드릴 BOSCH 18V','BOSCH 18V 신형'));
  assert.ok(!matches('drill','보쉬GSR 18V 2LI','보쉬 GSR 18V 3LI'));
});

test('물건별 질문, 정상 답과 1위는 모델마다 한 번, 같은 제품은 다른 등수까지 셉니다',async () => {
  const data = await loadFixture(), {borrowFixture:rows} = data.weeks[0];
  const chosen = borrowQuestions(rows,'2026-12-20');
  assert.equal(rows.length,8);
  assert.equal(chosen.size,8);
  for (const text of ['충전식 전동 드릴 비트 추천해 줘',rows[0].question.text]) {
    assert.equal(borrowQuestions([{...rows[0],question:{slug:'drill-bits',text}}],'2026-12-20').size,0);
  }
  const all = borrowCases(chosen,await readLoans());
  const item = k => all.find(x=>x.kind===k);
  const drill = item('drill');
  assert.equal(drill.slug,'home-tools-best-cordless-drill');
  assert.equal(drill.answers,6);
  assert.equal(drill.first.length,6);
  assert.deepEqual(drill.first[0],{ai:'챗GPT',name:'보쉬 GSR 12V-35'});
  assert.deepEqual(drill.borrow,[{ai:'챗GPT',line:'한 번만 쓴다면 주민센터에서 전동 드릴을 빌려 보세요.'}]);
  assert.deepEqual(item('beam').same.map(m=>[m.name,...m.by]),[['PF610P','구글 AI 개요','챗GPT']]);
  assert.equal(item('tent').borrow.length,2);
  assert.equal(item('case').borrow.length,0);
  assert.equal(item('brazier').first.length,1);
  assert.equal(item('dry').first[0].ai,'시험 모델');
  assert.equal(borrowQuestions([{...rows[0],question:{slug:'other',text:'부모님께 드릴 선물'}}],'2026-12-20').size,0);
});

test('시험판 밖에서는 실제 질문만 씁니다. 실패한 답을 거르고 주별로 가장 최근의 해당 질문을 고릅니다',async () => {
  const data = await loadFixture();
  data.test = false;
  assert.equal(plan(data).borrow.size,0);
  const old = data.weeks[0], latest = structuredClone(old);
  const drill = structuredClone(old.borrowFixture[0]);
  drill.responses[0].status = 'error';
  old.results.push(drill);
  latest.week = '2026-12-27';
  latest.results.push(latest.borrowFixture.find(r=>r.question.slug==='sports-camping-best-general'));
  data.weeks.unshift(latest);
  const {borrow} = plan(data);
  assert.equal(borrow.size,2);
  assert.equal(borrow.get('drill').week,old.week);
  assert.equal(borrow.get('tent').week,latest.week);
  assert.ok(!borrow.get('drill').first.some(f=>f.name==='보쉬 GSR 12V-35'));
});

test('여러 번호는 각각 누를 수 있고, 번호 없는 곳과 자료 속 HTML은 안전하게 표시합니다',async () => {
  const rows = csvRows(await readFile('fixture/loans.csv','utf8'));
  const bad = '"><script>시험</script>';
  rows[2].공구대여소명 += bad;
  const loans = placesFor(areas.find(([id])=>id===15120722),rows);
  const {weeks:[w]} = await loadFixture();
  const drill = w.borrowFixture.find(r=>r.question.slug==='home-tools-best-cordless-drill');
  drill.question.text += bad;
  drill.responses[0].entities[1].name += bad;
  const pages = new Map(), cases = borrowCases(borrowQuestions([drill],w.week),loans);
  borrowPages({url:'https://example.test',version:'test'},cases,(p,h)=>pages.set(p,h));
  assert.equal(pages.size,3);
  for (const html of pages.values()) {
    assert.deepEqual([...html.matchAll(/href="tel:([^"]+)"/g)].map(m=>m[1]),['02-111-2222','070-1234-5678']);
    assert.equal(html.match(/전화번호 찾기/g).length,1);
    assert.doesNotMatch(html,/<script>시험/);
    assert.match(html,/&lt;script&gt;시험/);
  }
});

test('모든 쪽의 정적 본문, 링크, 공유 그림, 사이트맵과 발행 크기를 확인합니다',async t => {
  const data = await mkdtemp(join(tmpdir(),'loans-'));
  t.after(()=>rm(data,{recursive:true,force:true}));
  const source = await loadFixture(), url = 'https://example.test/sub';
  const make = () => build({source,data,out:join(data,'site'),url,faces:false,log(){}});
  const {files,size,show,art} = await make();
  const pages = [...files.keys()].filter(p=>p.endsWith('/index.html'));
  assert.equal(pages.length,157);
  assert.deepEqual(art,{rendered:157,reused:0},'쪽마다 다른 공유 그림을 그립니다');
  const tool = new RegExp('^/(tools|'+Object.keys(questions).join('|')+')/');
  assert.equal(size.bytes,[...files.values()].reduce((sum,body)=>sum+Buffer.byteLength(body),0));
  for (const path of pages) assert.equal(await readFile(join(data,'site',path),'utf8'),files.get(path));
  assert.ok(Buffer.byteLength(files.get('/js/borrow.js')) < 5000);
  assert.ok(Math.max(...pages.map(p=>Buffer.byteLength(files.get(p)))) < 120000);
  const values = ['name','url','description','image'].map(()=>new Set()), images = new Set();
  for (const p of pages) {
    const h = files.get(p), meta = JSON.parse(h.match(/ld\+json">([^<]+)/)[1]);
    ['name','url','description','image'].forEach((k,i) => values[i].add(meta[k]));
    assert.equal(meta.url+'index.html',url+p);
    assert.ok(h.includes('<link rel="canonical" href="'+meta.url+'">'));
    assert.ok(h.includes('property="og:image" content="'+meta.image+'"'));
    assert.ok(files.get('/sitemap.xml').includes('<loc>'+meta.url+'</loc><lastmod>2026-12-20</lastmod>'));
    const pic = files.get(meta.image.slice(url.length));
    assert.ok(meta.image.endsWith('.png'));
    assert.ok(Buffer.isBuffer(pic));
    assert.equal(pic.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    assert.equal(pic.toString('ascii',12,16),'IHDR');
    assert.deepEqual([pic.readUInt32BE(16),pic.readUInt32BE(20)],[1200,630]);
    assert.ok(pic.includes('2026년 12월 20일 측정, 출처: GenRank.com · 시험 자료'));
    assert.match(h,/<meta property="og:image:width" content="1200">/);
    assert.match(h,/<meta property="og:image:height" content="630">/);
    assert.match(h,/<meta property="og:image:type" content="image\/png">/);
    assert.match(h,/<meta name="twitter:card" content="summary_large_image">/);
    const lines = [...h.matchAll(/<h1[^>]*><span>(.*?)<\/span>(?:\s*<span>(.*?)<\/span>)?<\/h1>/g)][0];
    const heading = lines.slice(1).filter(Boolean).map(line=>line.replace(/<[^>]+>/g,'')).join(', ');
    const count = (h.match(/<article /g)||[]).length;
    const alt = h.match(/<meta property="og:image:alt" content="([^"]+)">/)[1];
    if (tool.test(p)) assert.equal(alt,heading+'. '+(p==='/tools/index.html' ? '8개 동네 · 117곳' : '대여처 '+count+'곳'),p);
    else if (count) assert.equal(alt,heading.replace('에서 빌려 보세요','에서 빌려요')+'. 대여처 '+count+'곳',p);
    else assert.match(alt,/^.+ 사기 전에, .+에서 빌려요\. (새로 사면 [\d,]+원, 빌리면 .+|AI가 추천한 장난감 \d+가지가 있습니다|(\d+가지 중 )?\d+가지|(\d+개 동네 · |대여처 )\d+곳)$/,p);
    // 설명만 다른 PNG는 같은 그림입니다. 실제 화소를 담은 IDAT끼리 비교합니다.
    const chunks=[];
    for(let at=8;at<pic.length;) {
      const n=pic.readUInt32BE(at);
      if(pic.toString('ascii',at+4,at+8)==='IDAT') chunks.push(pic.subarray(at+8,at+8+n));
      at+=12+n;
    }
    assert.ok(chunks.length);
    images.add(Buffer.concat(chunks).toString('base64'));
    assert.match(h,/2026년 12월 20일 측정, 출처: GenRank\.com/);
    if (tool.test(p)) {
      const q = show.borrow.get(p === '/tools/index.html' ? 'drill' : p.split('/')[1]);
      assert.ok(h.includes('https://www.genrank.com/ko-kr/q/'+q.slug));
      assert.ok(h.includes(q.q));
      assert.ok(q.first.every(f=>h.includes(f.name)));
    } else {
      const said = show.toys[0].said.get(p.split('/')[1]);
      for (const s of said ?? []) assert.ok(h.includes('<b>'+s.ai+'</b>'),p+' '+s.ai);
      for (const s of said ?? []) assert.ok(show.toys[0].asked.some(q=>h.includes('https://www.genrank.com/ko-kr/q/'+q.slug)),p);
    }
    assert.match(h,/https:\/\/(www\.data\.go\.kr\/data\/\d{7,8}\/fileData\.do|seoultoy\.or\.kr\/renew\/|djscc\.kr\/front\/)/);
    assert.match(h,tool.test(p) ? /지금 남아 있는지는 전화로 확인하세요/ : /목록에 있어도 누가 빌려 갔을 수 있습니다. 가기 전에 꼭 확인하세요/);
    assert.doesNotMatch(h,/커튼봉을 달 건가요|보호 안경|겹친 제품|고장난 답|빈 답|빌리지 마세요|response_text/);
    for (const [,path] of h.matchAll(/(?:href|src)="([^"]+)"/g)) {
      if (path.startsWith('#')) assert.ok(h.includes('id="'+path.slice(1)+'"'),path);
      else if (path.startsWith('tel:')) assert.match(path,/^tel:0\d{1,2}-\d{3,4}-\d{4}$/);
      else if (!/^https?:\/\//.test(path)) {
        assert.ok(path.startsWith('/sub/'),path);
        const key = path.slice(4).split(/[?#]/)[0];
        assert.ok(files.has(key.endsWith('/')?key+'index.html':key),p+' → '+key);
      }
    }
  }
  for (const set of [...values,images]) assert.equal(set.size,pages.length);
  const html = route => files.get('/'+route+'index.html');
  assert.equal((html('tools/').match(/<article /g)||[]).length,117);
  assert.equal((html('tools/').match(/href="tel:/g)||[]).length,79);
  assert.match(html('tent/gwangju-gwangsan/'),/텐트\(런웨이브\) <b>무료<\/b>[^]*텐트\(아이거,4인용\) <b>10,000원/);
  assert.doesNotMatch(html('tent/gwangju-gwangsan/'),/tel:|<dt>주소/);
  assert.match(html('drill/gyeonggi-gwacheon/'),/신분증 지참[^]*15017162[^]*경기 과천시[^]*\(기준일 없음\)/);
  assert.doesNotMatch(html('drill/gyeonggi-gwacheon/'),/무료|class="fee"/);
  assert.match(html('tent/'),/AI 3개 중 2개가/);
  assert.match(html('beam/gwangju-seo/'),/PF610P[^]*구글 AI 개요, 챗GPT 추천/);
  const again = await make();
  assert.equal(again.written,0);
  assert.deepEqual(again.art,{rendered:0,reused:157});
  for (const [p,body] of files) assert.deepEqual(again.files.get(p),body,p);
  delete source.weeks[0].borrowFixture;
  await assert.rejects(make(),/미완성/);
  assert.equal(await readFile(join(data,'site/index.html'),'utf8'),html(''));
});

test('답의 웹 기호와 풀린 한글을 복원합니다',()=>{
  const decode=text=>unsign(unsign(text));
  assert.equal(decode('&quot;아무도 아닌 존재&quot; &#39;국립공원&#39; A &amp; B &#x27;끝&#x27;'), '"아무도 아닌 존재" \'국립공원\' A & B \'끝\'');
  assert.equal(decode('&lt;기생충&gt; &amp;quot;후기&amp;quot;'), '<기생충> "후기"');
  assert.equal(decode('R&D 예산과 AT&T; 이야기'), 'R&D 예산과 AT&T; 이야기');
  assert.equal(borrowSentence('**주민센터에서 빌려 보세요!**'.normalize('NFD')),'주민센터에서 빌려 보세요!');
});

test('이름 끝의 받침에 따라 조사를 고릅니다',()=>{
  assert.equal(closed('Microsoft Copilot'), true);
  assert.equal(closed('전동 드릴'), true);
  assert.equal(closed('통기타'), false);
  assert.equal(closed('Naver Blog'), false);
  assert.equal(closed('YouTube'), false);
  // 캠프, 블루호스트, 깃허브처럼 끝소리에 모음이 붙는 이름과 괄호가 딸린 이름입니다.
  for (const name of ['DataCamp', 'Bluehost', 'Microsoft', 'GitHub', 'Spreadsheet', '엔데버(NDEAVOR) (기업 행사 대행사)', '캔바 (Canva)']) assert.equal(closed(name), false, name);
  for (const name of ['TickTick', 'Slack', 'WhatsApp', 'Python', 'Reddit', '파이썬 (Python)', '랙돌(Ragdoll)']) assert.equal(closed(name), true, name);
});
