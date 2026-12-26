// 없는 주소마다 다른 말로 알립니다.
const home = new URL('..', import.meta.url).pathname;
const [kind, where, id] = location.pathname.slice(home.length).split('/').map(s => { try { return decodeURIComponent(s); } catch { return s; } });
const h1 = document.querySelector('h1'), lead = document.querySelector('.lead'), links = document.querySelector('.links');
const first = (text, href) => links.prepend(Object.assign(document.createElement('a'), { textContent: text, href }));
if (kind === 'q') { h1.textContent = '그런 대답은 없습니다'; lead.textContent = '질문이 바뀌었거나 이번 크레딧에 오르지 않았습니다'; }
if (kind === 'p') { h1.textContent = '크레딧에 없는 이름입니다'; lead.textContent = id ? `${id} 님의 글을 읽었다고 밝힌 AI가 이번에는 없었습니다` : '누구인지 주소에 적혀 있지 않습니다'; if (id) first('다시 찾기', `${home}find/?q=${encodeURIComponent(id)}`); }
if (kind === 'awards') { h1.textContent = '그 주의 시상식은 없습니다'; lead.textContent = '그 주에는 측정한 답이 없거나 주소가 잘못 적혔습니다'; first('이번 주 시상식', `${home}awards/`); }
if (kind === 'c') { h1.textContent = '그런 카테고리는 없습니다'; lead.textContent = '이번 크레딧에 이 카테고리의 대답이 없습니다'; }
