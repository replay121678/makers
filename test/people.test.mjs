import test from 'node:test';
import assert from 'node:assert/strict';
import { JOBS, readInput, readUrl, shardOf, splitTitle } from '../src/people.mjs';

const is = (url, job, person, name) => { const r = readUrl(url); assert.equal(r?.job, job, url); assert.equal(r.person, person, url); if (name) assert.equal(r.name, name, url); return r; };

test('네이버 블로그는 어떤 꼴의 주소라도 같은 사람, 같은 글입니다', () => {
  const same = ['https://blog.naver.com/soungwoo7377/222137800253', 'https://m.blog.naver.com/soungwoo7377/222137800253?referrerCode=1', 'http://blog.naver.com/PostView.naver?blogId=Soungwoo7377&logNo=222137800253&redirect=Dlog', 'https://m.blog.naver.com/PostView.nhn?logNo=222137800253&blogId=soungwoo7377', 'https://blog.naver.com/soungwoo7377?Redirect=Log&logNo=222137800253', 'https://soungwoo7377.blog.me/222137800253'];
  const works = new Set(same.map(u => is(u, '각본', 'naver/soungwoo7377').work));
  assert.deepEqual([...works], ['naver/soungwoo7377/222137800253']);
  assert.equal(readUrl('https://blog.naver.com/PostList.naver'), null);
});

test('티스토리, 브런치, 벨로그, 미디엄, 다음 블로그', () => {
  const t = is('https://tokano.tistory.com/m/14', '각본', 'tistory/tokano');
  assert.equal(t.work, readUrl('https://tokano.tistory.com/14?category=3').work);
  assert.equal(readUrl('https://a.tistory.com/entry/%EA%B1%B0%EC%8B%A4-%EC%8B%9D%EB%AC%BC').title, '거실 식물');
  is('https://brunch.co.kr/@writer/12', '각본', 'brunch/writer');
  is('https://velog.io/@dev/hello', '각본', 'velog/dev');
  is('https://medium.com/@kim/post-1', '각본', 'medium/kim');
  is('https://kim.medium.com/post-1', '각본', 'medium/kim');
  is('http://blog.daum.net/kim/12', '각본', 'daum/kim');
  is('https://blog.outsider.ne.kr/1700', '각본', 'site/blog.outsider.ne.kr', "Outsider's Dev Story");
});

test('영상은 주소가 달라도 하나이고, 채널 주소에서는 사람을 알아냅니다', () => {
  const ids = ['https://www.youtube.com/watch?v=Zr3jJkJkHRA&t=3s', 'https://youtu.be/Zr3jJkJkHRA?si=x', 'https://m.youtube.com/shorts/Zr3jJkJkHRA', 'https://www.youtube.com/embed/Zr3jJkJkHRA'].map(u => readUrl(u).work);
  assert.equal(new Set(ids).size, 1);
  assert.equal(readUrl('https://youtu.be/Zr3jJkJkHRA').name, '유튜브 영상');
  is('https://www.youtube.com/@SomeOne/videos', '촬영', 'youtube/@someone');
  is('https://www.instagram.com/plant.home/p/Cabc/', '촬영', 'instagram/plant.home');
  is('https://www.instagram.com/p/Cabc/', '촬영', null, '인스타그램 게시물');
  is('https://www.tiktok.com/@plant/video/7', '촬영', 'tiktok/@plant');
});

test('신문, 여럿이 쓰는 자리, 백과사전, 기관, 지도, 물건, GenRank', () => {
  is('https://www.chosun.com/a/2024/05/01/x', '취재', 'site/chosun.com', '조선일보');
  is('https://health.chosun.com/site/a.html', '취재', 'site/health.chosun.com', '헬스조선');
  is('https://n.news.naver.com/article/001/1', '취재', null, '네이버 뉴스에 실린 기사');
  is('https://cafe.naver.com/a/1?art=xx', '대사', null, '네이버 카페의 글');
  is('https://m.kin.naver.com/qna/detail.naver?d1id=8&docId=1', '대사', null, '네이버 지식iN의 답');
  is('https://www.reddit.com/r/a/comments/1/b', '대사', null, '레딧의 글');
  is('https://namu.wiki/w/x', '자료 조사', null, '나무위키 편집자들');
  is('https://ko.m.wikipedia.org/wiki/x', '자료 조사', null, '위키백과 편집자들');
  is('https://www.snuh.org/health', '의학 자문', 'site/snuh.org', '서울대학교병원');
  is('https://plants.example.go.kr/a', '자문', 'site/example.go.kr', 'example.go.kr');
  is('https://m.place.naver.com/restaurant/1', '장소', null, '네이버 플레이스');
  is('https://www.google.com/maps/place/x', '장소', null, '구글 지도');
  is('https://smartstore.naver.com/a/products/1', '소품', 'site/smartstore.naver.com', '네이버 스마트스토어');
  is('https://brand.example.com/product/detail.html?product_no=3', '소품', 'site/example.com');
  is('https://www.genrank.com/ko-kr/c/x', '기록', null, 'GenRank.com');
  is('https://sinabrolabs.kr/fortune/fengshui/livingroom-plant/', '풍수', 'site/sinabrolabs.kr', '시나브로랩스');
});

test('무엇인지 모르는 누리집에는 단정하는 일을 붙이지 않습니다', () => {
  is('https://www.yugacrew.com/crewletter/a', '도움 주신 곳', 'site/yugacrew.com', 'yugacrew.com');
  assert.equal(readUrl('https://aiplant.org/ko/a', '거실 식물 - AI Plant').name, 'AI Plant');
  assert.equal(readUrl('https://aiplant.org/ko/a', '거실 식물 - 다른 이름').name, 'aiplant.org');
});

test('질의 문자열로 글을 가르는 곳은 다른 글로, 꼬리표만 다른 것은 같은 글로 봅니다', () => {
  const a = readUrl('https://x.co.kr/view?no=1&utm_source=a').work, b = readUrl('https://x.co.kr/view?no=1&fbclid=2').work, c = readUrl('https://x.co.kr/view?no=2').work;
  assert.equal(a, b); assert.notEqual(a, c);
});

test('글이 아니거나 열면 안 되는 주소는 버립니다', () => {
  for (const u of ['javascript:alert(1)', 'data:text/html,x', '', 'https://search.naver.com/search.naver?query=a', 'https://www.google.com/search?q=a', 'ftp://a.com/b']) assert.equal(readUrl(u), null, u);
  assert.equal(readUrl('https://www.google.com/url?q=https://tokano.tistory.com/14').person, 'tistory/tokano');
});

test('제목 끝의 누리집 이름은 뗍니다', () => {
  assert.equal(splitTitle('거실 화분 추천 - 네이버 블로그').title, '거실 화분 추천');
  assert.deepEqual(splitTitle('풍수: 추천 6가지와 관리법 | Sinabro Labs', 'sinabrolabs.kr'), { title: '풍수: 추천 6가지와 관리법', name: 'Sinabro Labs' });
});

test('찾기 칸에는 주소도 아이디도 들어갑니다', () => {
  assert.equal(readInput('m.blog.naver.com/Soungwoo7377').key, 'naver/soungwoo7377');
  assert.equal(readInput(' @Tokano ').id, 'tokano');
  assert.equal(readInput('https://youtu.be/Zr3jJkJkHRA').key, 'youtube:zr3jjkjkhra');
  assert.equal(readInput('cafe.naver.com/a/1').crowd, '네이버 카페의 글');
  assert.equal(readInput('  '), null);
  assert.equal(shardOf('tokano', 16), shardOf('tokano', 16));
});

test('맡은 일의 이름은 겹치지 않습니다', () => assert.equal(new Set(JOBS.map(j => j.name)).size, JOBS.length));
test('제목 자리에 주소만 온 글은 제목을 비운다', () => {
  for (const only of ['youtube.com', 'tistory.com', 'www.gy-senior.com', 'https://namu.wiki/']) assert.equal(splitTitle(only, only).title, '');
  for (const real of ['ASP.NET 배우기', 'Node.js', '2026.12.27 일기', 'booking.com 후기']) assert.equal(splitTitle(real, 'a.com').title, real);
});
