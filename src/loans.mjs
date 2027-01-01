import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const kinds = {
  drill:'전동 드릴', tent:'텐트', brazier:'화로대', grill:'그릴', case:'캐리어',
  beam:'프로젝터', guitar:'통기타', dry:'제습기',
};

// 주소는 자료의 순번이나 센터 이름이 바뀌어도 그대로 둡니다.
export const areas = [
  [15089899, 'seoul-yangcheon', '서울 양천구'],
  [15120722, 'seoul-dongdaemun', '서울 동대문구'],
  [15098015, 'seoul-seongbuk', '서울 성북구'],
  [15017162, 'gyeonggi-gwacheon', '경기 과천시'],
  [15134778, 'gwangju-seo', '광주 서구'],
  [15168882, 'gwangju-gwangsan', '광주 광산구'],
  [15116638, 'gwangju-nam', '광주 남구'],
  [15132049, 'daegu-seo', '대구 서구'],
  [15135984, 'daegu-dalseo', '대구 달서구'],
];

export function csvRows(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n') + '\n';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (text[i+1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (ch === '"' && !cell) quoted = true;
    else if (ch === ',' || ch === '\n') {
      row.push(cell.trim());
      cell = '';
      if (ch === '\n') {
        if (row.length > 1) rows.push(row);
        row = [];
      }
    } else cell += ch;
  }
  if (quoted) throw Error('CSV의 따옴표가 닫히지 않았습니다');
  const header = rows.shift().map(key => key.replace(/\s/g, ''));
  return rows.map(values => Object.fromEntries(header.map((k,i) => [k, values[i] ?? ''])));
}

// 공구 목록의 구분자만 풉니다. 괄호 속 치수와 개별 물품의 모델 번호는 쪼개지 않습니다.
function tools(list) {
  const names = [];
  let depth = 0, part = '';
  for (const ch of list) {
    if ('(['.includes(ch)) depth++;
    if (')]'.includes(ch) && depth) depth--;
    if (!depth && '/+,\n'.includes(ch)) { names.push(part.trim()); part = ''; }
    else part += ch;
  }
  return [...names, part.trim()].filter(Boolean);
}

export function loanKind(name) {
  const n = name.replace(/\s/g, '');
  if (/드릴|드라이버/.test(n) &&
      !/기리|날|비트|빗트|드릴용|드라이버용|육각드릴|수동|주먹|시계|정밀|몽키|스탠드|리무버|거치|충전기|배터리(?!식)|드릴세트\(USA\)/i.test(n) &&
      (/전동|충전|[유무]선|[해햄헤]머|함마|진동|임[팩펙]|전기|콘크리트|핸드드릴|미니드릴|드라이버드릴|드릴드라이버/.test(n) || /^드릴(등)?$/.test(n))) return 'drill';
  if (/텐트/.test(n) && !/텐트용|고정|[팩펙]|망치|매트|폴대|그라운드|시트|로프|가방|볼텐트|차량용/.test(n)) return 'tent';
  if (/화로/.test(n) && !/집게|장갑|받침|화로대용|석쇠|가방/.test(n)) return 'brazier';
  if (/그릴|버너|스토브|구이바다/.test(n) && !/그릴판|집게|솔|바람막이|테이블|가방|버너용/.test(n)) return 'grill';
  if (/캐리어|여행용가방/.test(n) && !/카트|핸드캐리어|운반|공룡|반려|커버/.test(n)) return 'case';
  if (/프로젝터|빔프로젝트/.test(n) && !/스크린|거치|삼각대|가방/.test(n)) return 'beam';
  if (/통[기키]타|^기타$/.test(n) && !/기타줄|가방|받침|거치/.test(n)) return 'guitar';
  if (/제습기/.test(n) && !/필터|물통/.test(n)) return 'dry';
}

export function phoneNumbers(text = '') {
  const found = [];
  const pattern = /(?<!\d)(?:(02|0\d{2})[)\s.-]*(\d{3,4})|1[568]\d{2})[\s.-]*(\d{4})(?!\d)/g;
  for (const [all, area, mid, end] of text.matchAll(pattern)) {
    found.push([area, mid ?? all.slice(0,4), end].filter(Boolean).join('-'));
  }
  return [...new Set(found)];
}

export function won(value) {
  const s = String(value ?? '').trim();
  if (!s || s === '-') return '';
  const amounts = s.replaceAll(',', '').split(/\s*[~～∼-]\s*/);
  if (!amounts.every(v => /^\d+\s*원?$/.test(v))) return s;
  return amounts.map(v => {
    const n = parseInt(v,10);
    return n ? n.toLocaleString('ko-KR') + '원' : '무료';
  }).join('~');
}

function details(src, r) {
  switch (src) {
    case 15089899: return { name:r.명칭, names:tools(r.공구보유현황), addr:r.도로명, time:r.대여가능시간, limit:r.대여한도 };
    case 15120722: return { name:r.공구대여소명, names:tools(r.비치공구), addr:r.도로명주소 };
    case 15098015: return { name:r.공구대여소, names:tools(r.비치공구류), addr:r.소재지도로명주소 };
    case 15017162: {
      const hours = [r.운영시작시각, r.운영종료시각].map(s => s.slice(0,5)).filter(Boolean).join('~');
      return { name:r.공구대여소, names:tools(r.공구종류), addr:r.도로명주소, who:r.대여조건,
        time:[r.운영요일,hours].filter(Boolean).join(' ') };
    }
    case 15134778: return {
      name:/^(물품)?배달$/.test(r.공유센터명) ? '물품배달' : r.공유센터명 + ' 공유센터',
      who:r.대여대상자, how:r.대여방법, names:[r.물품명],
    };
    case 15168882: return { name:r.관리기관명, names:[r.품명] };
    case 15116638: return { name:'남구 물품공유센터', names:[r.품명] };
    case 15132049:
    case 15135984: return { name:(r.동명 || r.행정동) + ' 행정복지센터',
      names:[[r.품명 || r.도구명, r.규격].filter(Boolean).join(' ')] };
  }
}

// 수량은 파일에 실린 보유 수량입니다. 대여 가능한 수량으로 화면에 올리지 않습니다.
export function placesFor([src, slug, area], rows) {
  const places = new Map();
  for (const r of rows) {
    const { names, name, ...info } = details(src, r);
    const key = name.replace(/\s/g, '');
    const phones = phoneNumbers(r.전화번호 || r.연락처 || r.문의);
    const fee = won(r['대여료(원)'] ?? r.대여료 ?? r.대여금액);
    const count = Number(r.개수 || r.수량) || null;
    for (const item of names) {
      const kind = loanKind(item);
      if (!kind) continue;
      if (!places.has(key)) {
        const lat = Number(r.위도), lon = Number(r.경도);
        const point = lat > 0 && lat <= 90 && lon > 0 && lon <= 180 ? { lat, lon } : {};
        places.set(key, { src, slug, area, name, time:r.운영시간, term:r.대여기간,
          date:r.데이터기준일자 || r.작성기준일 || '', ...info, ...point, phones:[], items:[] });
      }
      const place = places.get(key);
      for (const phone of phones) if (!place.phones.includes(phone)) place.phones.push(phone);
      // 같은 이름이라도 요금이 다르면 구별합니다 (광주 남구 핸드드릴).
      const same = place.items.find(i => i.name.replace(/\s/g,'') === item.replace(/\s/g,'') && i.fee === fee);
      if (!same) place.items.push({ kind, name:item, fee, count });
      else if (count) same.count += count;
    }
  }
  return [...places.values()];
}

export async function readLoans(dir = fileURLToPath(new URL('../loans/', import.meta.url))) {
  const lists = await Promise.all(areas.map(async area => {
    const text = await readFile(join(dir, area[0] + '.csv'), 'utf8');
    return placesFor(area, csvRows(text));
  }));
  return lists.flat();
}
