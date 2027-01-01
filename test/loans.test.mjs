import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { areas, csvRows, kinds, loanKind, phoneNumbers, placesFor, readLoans, won } from '../src/loans.mjs';

test('따옴표, 쉼표와 줄바꿈이 든 CSV를 읽고, 같은 곳과 같은 공구를 한 번만 셉니다', async () => {
  assert.deepEqual(csvRows('\ufeff물 품 명,비고\r\n"둘, 셋","한""글\n두 줄"'), [{물품명:'둘, 셋',비고:'한"글\n두 줄'}]);
  const rows = csvRows(await readFile('fixture/loans.csv','utf8'));
  const places = placesFor(areas.find(([id]) => id === 15120722),rows);
  assert.equal(places.length,2);
  const [a,b] = places;
  assert.equal(a.addr,'가람길 3, 2층');
  assert.deepEqual(a.items.map(i=>i.name),['전동드릴','무선드릴(대/소)']);
  assert.deepEqual(a.phones,['02-111-2222','070-1234-5678']);
  assert.equal(a.items[0].fee,'1,000원~2,000원');
  assert.deepEqual([b.phones,b.addr,b.items[0].fee,b.date,b.lat,b.lon],[[],'','','',undefined,undefined]);
  assert.deepEqual(phoneNumbers('031-123-9876 / 1588-1111, 123 / 0212345678'),['031-123-9876','1588-1111','02-1234-5678']);
  assert.deepEqual(['','무료','0원',0,'10,000','1000~2000원','1일 500원'].map(won),
    ['','무료','무료','무료','10,000원','1,000원~2,000원','1일 500원']);
});

test('부속품과 용도가 다른 물건은 빼고, 파일마다 다르게 적힌 본체를 찾습니다', () => {
  for (const n of ['기리','드릴날세트','전동드릴비트 세트','전동드릴용 세트','임팩트드릴 비트세터','드릴기리셋트 19PCS',
    '주먹드라이버','텐트고정팩(5종)','텐트용 옵션 그라운드시트','망치(텐트설치용)','볼텐트','차량용 텐트','텐트 폴대',
    '화로대 집게','버너 바람막이 L','우드버너테이블','접이식 핸드캐리어','반려동물캐리어','빔프로젝터 스크린','우쿨렐라']) {
    assert.equal(loanKind(n),undefined,n);
  }
  for (const [n,k] of Object.entries({'유선드릴':'drill','무선드릴':'drill','전동 헤머 드릴':'drill',
    '충전햄머드릴 DCD805(20V, 배터리식)':'drill','스토브 구이바다 M':'grill','캠핑용 빔프로젝트':'beam',
    '통키타[96cm]':'guitar','펭귄얼음깨기':undefined,'원터치 그늘막[에르젠280 퀵돔오토텐트]':'tent'})) {
    assert.equal(loanKind(n),k,n);
  }
});

test('지자체 아홉 파일의 대여처와 곳별 품목 수, 요금과 기준일을 대조합니다',async () => {
  const places = await readLoans();
  assert.equal(places.length,118);
  assert.equal(new Set(places.map(p => p.src)).size,9);
  assert.equal(places.filter(p=>p.phones.length).length,79);
  assert.equal(places.filter(p=>p.lat && p.lon).length,46);
  const counts = {};
  for (const kind in kinds) {
    const lists = places.map(p=>p.items.filter(i=>i.kind===kind)).filter(l=>l.length);
    counts[kind] = [lists.length,lists.flat().length];
  }
  assert.deepEqual(counts,{drill:[117,247],tent:[8,29],brazier:[2,3],grill:[8,18],
    case:[5,7],beam:[7,8],guitar:[2,2],dry:[3,3]});
  assert.equal(places.filter(p=>p.area==='서울 양천구').length,24);
  assert.ok(!places.some(p=>p.name.includes('내당2,3동')));
  assert.ok(places.filter(p=>p.src===15098015).every(p=>p.items[0].name==='드릴 등'));
  assert.ok(places.filter(p=>p.src===15017162).every(p=>p.who.includes('신분증') && p.items.every(i=>!i.fee)));
  assert.deepEqual([...new Set(places.filter(p=>!p.date).map(p=>p.src))],[15017162,15134778,15135984]);
  const tent = places.find(p=>p.src===15168882).items.find(i=>i.name==='텐트(나노, 2인용)');
  assert.deepEqual([tent.count,tent.fee],[2,'3,000원']);
  const drills = places.find(p=>p.src===15116638).items.filter(i=>i.name==='핸드드릴(충전)');
  assert.deepEqual(drills.map(i=>[i.fee,i.count]),[['200원',1],['900원',3]]);
  const stoves = places.find(p=>p.name==='화정2 공유센터').items.filter(i=>i.name==='스토브(버너, 1구)');
  assert.deepEqual(stoves.map(i=>i.count),[8]);
});
