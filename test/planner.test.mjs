import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const script = await readFile('site/toy.js', 'utf8');
const home = 'https://example.test/sub/';
function element(data = {}) {
  const events = {};
  return { children:[], append(...items) { this.children.push(...items); },
    addEventListener(type, fn) { events[type] = fn; },
    fire(type, event = {}) { events[type]?.(event); }, ...data };
}

// 한국은 1월 1일 금요일, 미 서부는 아직 12월 31일입니다.
function open({ now = '2026-12-31T15:30Z', days = '14', open = '23456', plans = [], scene = true,
  shelf = true, item = '할리갈리', pathname = '/sub/halli/seoul-gwanak/' } = {}) {
  const input = element(), note = {}, put = element(), send = element(), notes = [], files = [];
  const ticket = { querySelector:() => ({textContent:'도서관, 본점'}), querySelectorAll:() => [] };
  const plan = { dataset:{item,open,days}, closest:() => ticket,
    querySelector:k => k === 'input' ? input : note, querySelectorAll:() => [put,send] };
  const main = { prepend:row => notes.push(row.children[1]) };
  const late = { dataset:{week:'2026-12-22'}, hidden:true };
  const document = {
    querySelectorAll:k => k === '.plan' ? [plan] : [],
    querySelector:k => ({'header a':{href:home},main,'.scene':scene,'.room':shelf,'#late':late})[k],
    createElement:() => element({ click() {} })
  };
  let time = Date.parse(now), json = JSON.stringify(plans);
  const Clock = class extends Date {
    constructor(...args) { super(...(args.length ? args : [time])); }
    static now() { return time; }
  };
  const localStorage = {getItem:k => k === 'plans' ? json : null, setItem(k,v) { if (k === 'plans') json = v; }};
  runInNewContext(script, {document, localStorage, Date:Clock, location:{pathname,href:home+pathname.slice(5)},
    Blob:class { constructor([text]) { files.push(text); } }, URL:{createObjectURL:() => 'blob:test'}, addEventListener() {}});
  return { input, put, note, notes, files, late, read:() => JSON.parse(json),
    set(day) { input.value = day; input.fire('input'); }, tomorrow() { time += 864e5; } };
}

test('한국 날짜로 오늘과 다음 여는 날을 정하고 열흘째에는 지연을 알리지 않습니다', t => {
  const original = process.env.TZ;
  t.after(() => { if (original === undefined) delete process.env.TZ; else process.env.TZ = original; });
  for (const zone of ['America/Los_Angeles','Asia/Seoul']) {
    process.env.TZ = zone;
    const p = open({open:'12345'});
    assert.equal(p.input.min, '2027-01-01', zone);
    assert.equal(p.input.value, '2027-01-04', zone);
    assert.equal(open({now:'2027-01-01T06:00Z'}).late.hidden,true);
    assert.equal(open({now:'2027-01-01T15:00Z'}).late.hidden,false);
  }
});

test('이미 지난 날은 영업일이어도 달력과 알림에 넣지 않습니다', () => {
  const p = open({now:'2027-01-05T03:00Z'});
  p.set('2027-01-02');
  assert.equal(p.put.disabled,true);
  assert.match(p.note.textContent,/오늘|지난/);
  p.set('2027-01-05');
  assert.equal(p.put.disabled,false);
  p.tomorrow();
  p.put.fire('click');
  assert.equal(p.files.length,0);
  assert.deepEqual(p.read(),[]);
});

test('용산에서 10일 뒤가 월요일이면 그 앞에 여는 일요일을 반납일로 잡습니다', () => {
  const p = open({days:'10',open:'023456'});
  p.set('2027-01-08');
  assert.match(p.note.textContent, /10일 뒤인 1월 18일은 쉬는 날이라, 그 앞의 1월 17일에 반납할 것도/);
  p.put.fire('click');
  assert.doesNotMatch(p.files[0], /DTSTART;VALUE=DATE:20270118/);
  assert.match(p.files[0], /DTSTART;VALUE=DATE:20270117/);
  assert.equal(p.read()[0].back,'2027-01-17');
  assert.match(p.note.textContent, /1월 17일에 반납하는/);
});

test('같은 날 같은 물건을 다른 동네에서 빌려도 달력 식별자가 겹치지 않습니다', () => {
  const ids = pathname => {
    const p = open({pathname,open:''});
    p.set('2027-12-27');
    p.put.fire('click');
    assert.deepEqual([p.read()[0].go,p.read()[0].back],['2027-12-27','2028-01-10']);
    return [...p.files[0].replaceAll('\r\n ','').matchAll(/^UID:(.+)$/gm)].map(m => m[1]);
  };
  const a = ids('/sub/halli/muan/'), b = ids('/sub/halli/uljin/');
  assert.equal(new Set([...a,...b]).size,4);
  assert.deepEqual(ids('/sub/halli/muan/'),a);
});

test('달력은 윤일과 기호를 보존하고 네 바이트 글자가 많아도 한 줄에 75바이트를 넘지 않습니다', () => {
  const item = '🐳'.repeat(32)+' A;B,C\\D', p = open({item, open:''});
  p.set('2028-02-15');
  p.put.fire('click');
  const text = p.files[0], unfolded = text.replaceAll('\r\n ','');
  assert.match(unfolded,/DTSTART;VALUE=DATE:20280229/);
  assert.ok(unfolded.includes('SUMMARY:'+'🐳'.repeat(32)+' A\\;B\\,C\\\\D 빌리러 가기'));
  assert.ok(text.split('\r\n').every(line => Buffer.byteLength(line) <= 75));
});

test('불이 켜진 칸이 없는 동네에서도 지난 일정을 지우고 남은 날을 알립니다', () => {
  const plans = [
    {item:'도블',url:'/sub/dobble/',go:'2026-12-20',back:'2027-01-03'},
    {item:'할리갈리',url:'/sub/halli/',go:'2026-12-30',back:''}
  ];
  const p = open({scene:false,plans,now:'2027-01-01T03:00Z'});
  assert.deepEqual(p.read(), plans.slice(0,1));
  assert.match(p.notes.join(''),/반납하는 날은 1월 3일이고, 2일 남았습니다/);
});

test('손상된 저장 목록 한 건 때문에 날짜 선택과 나머지 알림이 사라지지 않습니다', () => {
  const valid = {item:'도블',url:'/sub/dobble/',go:'2027-01-05',back:''};
  for (const plans of [{},[null,valid], [{...valid,url:'https://example.test/elsewhere'},valid]]) {
    const p = open({plans});
    assert.ok(p.input.value);
    assert.equal(p.notes.length, Array.isArray(plans) ? 1 : 0);
  }
});

test('문을 닫는 요일과 빈 날짜를 막고 대여 기간을 모르면 방문만 기록합니다', () => {
  const p = open({days:''});
  for (const day of ['','2027-01-03','2027-01-04']) {
    p.set(day);
    assert.equal(p.put.disabled,true);
  }
  p.set('2027-01-05');
  p.put.fire('click');
  assert.equal(p.files[0].match(/BEGIN:VEVENT/g).length,1);
  assert.equal(p.read()[0].back,'');
});
