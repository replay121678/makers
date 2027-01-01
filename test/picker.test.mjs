import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const home = 'https://example.test/sub/';
function picker(script, hash = '') {
  const visits = [], fields = {}, events = {}, stored = new Map();
  const location = { origin:'https://example.test', pathname:'/sub/louie/', hash,
    href:home+'louie/'+hash, assign:url => visits.push(url) };
  const nav = (id, paths) => ({
    id, getAttribute:() => id === 'kinds' ? '장난감' : '동네',
    children:paths.map(([textContent, path], i) => ({
      textContent, href:home+path, hasAttribute:() => i === 0,
      dataset:{key:String(i),group:i ? '목록에 없는 곳' : ''}
    }))
  });
  const kinds = nav('kinds',[['루핑루이','louie/'],['도블','dobble/'],['할리갈리','halli/']]);
  const towns = nav('towns',[['우리 동네','louie/'],['무안군','louie/#muan'],['진안군','louie/#jinan']]);
  const anchors = [kinds,towns].map(n => ({getAttribute:() => '#'+n.id, replaceWith:s => { fields[n.id] = s; }}));
  function createElement() {
    const listeners = {};
    return { children:[], style:{ setProperty() {} },
      append(o) { o.parentElement=this; this.children.push(o); }, add(o) { this.append(o); },
      get options() { return this.children.flatMap(c => c.children ?? [c]); },
      get selectedIndex() { return this.options.findIndex(o => o.selected); },
      set selectedIndex(n) { this.options.forEach((o,i) => {o.selected = n === i;}); },
      get selectedOptions() { return this.options.filter(o => o.selected); },
      get value() { return this.selectedOptions[0]?.value; },
      set value(v) { this.selectedIndex = this.options.findIndex(o => o.value === v); },
      setAttribute() {},
      addEventListener(k,f) { listeners[k]=f; },
      fire(k,key) { let stopped=false; listeners[k]?.({key,preventDefault(){stopped=true;}}); return stopped; }
    };
  }
  const document = {
    getElementById:id => ({kinds,areas:towns,choices:{}})[id],
    querySelectorAll:key => key === '.pick' ? anchors : [],
    querySelector:key => key === 'header a' ? {href:home} : key.startsWith('select') ? fields.towns :
      key.startsWith('h1 a') ? anchors[key.includes('kinds') ? 0 : 1] : ({'#towns':towns,'#kinds':kinds})[key],
    createElement
  };
  runInNewContext(script, {document, location, localStorage:storedAPI(stored),
    addEventListener:(k,f) => {events[k]=f;}, dispatchEvent:() => true, CustomEvent:class {},
    Option:class { constructor(text,value,defaultSelected,selected){Object.assign(this,{text,value,defaultSelected,selected});} }
  });
  return {visits,fields,stored,move(hash) {location.hash=hash;location.href=home+'louie/'+hash;events.hashchange?.();}};
}
function storedAPI(stored) {
  return {getItem:k => stored.get(k),setItem:(k,v) => stored.set(k,v)};
}
const toy = await readFile('site/toy.js','utf8');
const tools = (await readFile('site/look.js','utf8')).split('const slip =')[0];
for (const [name,script] of [['장난감',toy],['공구',tools]]) {
  test(name+' 고르기에서 방향키로 두 칸을 둘러보고 엔터로 선택합니다', () => {
    for (const key of ['kinds','towns']) {
      const {visits,fields} = picker(script), select = fields[key];
      for (let i=1; i<=2; i++) {
        if (!select.fire('keydown','ArrowDown')) {
          select.selectedIndex = i;
          select.fire('change');
        }
        select.fire('keyup','ArrowDown');
        assert.equal(select.selectedIndex,i);
        assert.equal(visits.length,0);
      }
      select.fire('keydown','Enter');
      assert.deepEqual(visits,[home+(key === 'kinds' ? 'halli/' : 'louie/#jinan')]);
    }
  });
  test(name+' 고르기에서 마우스로 고르면 곧바로 이동합니다', () => {
    const {visits,fields} = picker(script);
    fields.kinds.selectedIndex = 1;
    fields.kinds.fire('change');
    assert.deepEqual(visits,[home+'dobble/']);
  });
}
test('목록에 없는 동네로 바로 오거나 뒤로 가도 표시와 저장한 동네가 맞습니다', () => {
  const {fields,stored,move} = picker(toy,'#muan');
  assert.equal(fields.towns.selectedOptions[0].text,'무안군');
  assert.equal(stored.get('town'),'무안군');
  move('#jinan');
  assert.equal(fields.towns.selectedOptions[0].text,'진안군');
  assert.equal(stored.get('town'),'진안군');
  move('');
  assert.equal(fields.towns.selectedOptions[0].text,'우리 동네');
});
