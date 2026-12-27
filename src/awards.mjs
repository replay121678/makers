// 한 주의 명단을 모아 상을 정합니다. 「대답 한 편」은 질문 하나에 AI들이 한 답의 묶음입니다. 부수 효과가 없습니다.
import { jobOf } from './people.mjs';
import { peopleOf } from './films.mjs';
import { josa, pieces, several, toward } from './ko.mjs';

const TIE = 3;

function gather(films) {
  const works = new Map(), people = new Map();
  for (const film of films) for (const p of peopleOf(film)) {
    if (p.person) {
      const who = people.get(p.person) || { ...p, ais: new Set(), works: new Map(), films: [] };
      who.films.push(film);
      p.ais.forEach(a => who.ais.add(a));
      p.works.forEach(w => who.works.set(w.work, w));
      people.set(p.person, who);
    }
    for (const w of p.works) {
      const work = works.get(w.work) || { ...w, who: p, ais: new Set(), films: [] };
      work.films.push(film);
      w.ais.forEach(a => work.ais.add(a));
      if (!work.year) work.year = w.year;
      if (!work.title) work.title = w.title;
      works.set(w.work, work);
    }
  }
  return { works: [...works.values()], people: [...people.values()] };
}

// 가장 큰 것을 고릅니다. 같은 것이 셋이 넘으면 가리지 않습니다.
function top(list, ...keys) {
  if (!list.length) return { won: [], tied: 0 };
  const beats = (a, b) => { for (const k of keys) if (k(a) !== k(b)) return k(b) - k(a); return 0; };
  const sorted = [...list].sort(beats), won = sorted.filter(x => beats(x, sorted[0]) === 0);
  return won.length > TIE ? { won: [], tied: won.length } : { won, tied: 0 };
}

export function awards(films, { before = null, week = films[0]?.week, all = films } = {}) {
  const { works, people } = gather(films);
  const writing = works.filter(w => jobOf(w.who.job).solo), makers = people.filter(p => jobOf(p.job).solo || p.job === '촬영');
  const text = works.filter(w => !['기록', '장소'].includes(w.who.job));
  const prize = (name, how, list, keys, enough, none, because, link) => {
    const { won, tied } = top(list.filter(enough), ...keys);
    return { name, how, none: won.length ? '' : tied ? `같은 수가 ${pieces(tied, link === 'people' ? '사람' : '편')}이라 가리지 않았습니다` : none, winners: won.map(x => ({ item: x, because: because(x) })), kind: link };
  };
  const answered = x => `대답 ${pieces(x.films.length)}`;
  const list = [
    prize('각본상', '혼자 쓴 글마다 근거가 된 대답을 세고, 같으면 읽은 AI의 수를 보았습니다', writing, [w => w.films.length, w => w.ais.size], w => w.films.length > 1,
      '두 편 이상의 대답에 근거가 된 글이 없었습니다', w => `${answered(w)}의 근거가 되었습니다`, 'works'),
    prize('다작상', '블로그와 채널마다 이름이 오른 대답을 세고, 같으면 오른 글의 수를 보았습니다', makers, [p => p.films.length, p => p.works.size], p => p.films.length > 1,
      '두 편 이상의 대답에 이름이 오른 사람이 없었습니다', p => `${answered(p)}에 이름이 올랐습니다`, 'people'),
    prize('공로상', '쓴 해를 아는 글 가운데 가장 이른 해를 고르고, 같으면 근거가 된 대답과 읽은 AI의 수를 보았습니다', text.filter(w => w.year), [w => -w.year, w => w.films.length, w => w.ais.size], () => true,
      '쓴 해를 알아낸 글이 없었습니다', w => `${w.year}년에 쓴 글이 지금도 AI의 근거입니다`, 'works'),
    prize('앙상블상', '글마다 그 글을 읽은 AI의 수를 세고, 같으면 근거가 된 대답의 수를 보았습니다', text, [w => w.ais.size, w => w.films.length], w => w.ais.size > 1,
      '둘 이상의 AI가 함께 읽은 글이 없었습니다', w => `AI ${josa(several(w.ais.size), '이', '가')} 함께 읽었습니다`, 'works'),
    before
      ? prize('신인상', '지난 명단에 없던 블로그와 채널만 놓고 이름이 오른 대답을 세었습니다', makers.filter(p => !before.has(p.person)), [p => p.films.length, p => p.works.size], p => p.films.length > 1,
        '두 편 이상의 대답에 이름이 오른 새 사람이 없었습니다', p => `처음 나와 ${answered(p)}에 이름이 올랐습니다`, 'people')
      : { name: '신인상', how: '지난 명단에 없던 블로그와 채널만 놓고 이름이 오른 대답을 셉니다', none: '첫 명단이라 모두가 처음입니다. 다음 주부터 드립니다', winners: [], kind: 'people' },
  ];

  // 화면에 올릴 대답은 혼자 쓴 글이 많은 것으로 골랐으므로, 사실은 받은 대답 모두에서 셉니다.
  const silent = new Map(), read = all === films ? works : gather(all).works;
  for (const film of all) for (const v of film.voices) {
    const s = silent.get(v.ai) || { ai: v.ai, answers: 0, silent: 0 };
    s.answers++; if (v.silent) s.silent++;
    silent.set(v.ai, s);
  }

  const leaning = all.filter(f => f.solo > 0).length, shared = read.filter(w => w.ais.size > 1).length;
  const places = new Map();
  for (const w of read) places.set(w.who.where || w.who.name, (places.get(w.who.where || w.who.name) || 0) + 1);
  const [place, many] = [...places].sort((a, b) => b[1] - a[1])[0] || ['', 0];
  // 상은 고른 대답에서, 사실은 받은 대답 모두에서 세어 글의 수가 다르므로 어디에서 센 수인지 함께 적습니다.
  const from = `받은 대답 ${josa(pieces(all.length), '이', '가')} 읽은 글 ${pieces(read.length)}`;
  const facts = [
    { text: all.length >= 10 && leaning && leaning < all.length ? `혼자 쓴 글에 기댄 대답은 열 편 가운데 ${share(leaning, all.length)}입니다.` : `살펴본 대답 ${all.length === 1 ? `한 편은` : `${pieces(all.length)} 가운데 ${leaning === all.length ? '한 편도 빠짐없이' : leaning ? pieces(leaning) + '이' : '한 편도'}`} 혼자 쓴 글에 ${leaning ? '기댔습니다' : '기대지 않았습니다'}.`, how: `근거에 개인 블로그가 한 편이라도 있는 대답 ${leaning}편 ÷ 살펴본 대답 ${all.length}편` },
    { text: shared ? `${from} 가운데 둘 이상의 AI가 함께 읽은 글은 ${pieces(shared)}${shared * 4 < read.length ? '뿐' : ''}입니다.` : `${from} 가운데 둘 이상의 AI가 함께 읽은 글은 한 편도 없습니다. AI마다 다른 글을 읽었습니다.`, how: `주소가 같은 글을 하나로 묶은 뒤 두 AI 이상이 인용한 글 ${shared.toLocaleString('ko-KR')}편 ÷ 모든 글 ${read.length.toLocaleString('ko-KR')}편` },
    { text: `가장 많은 글이 나온 곳은 ${toward(place)}, ${pieces(many)}입니다.`, how: `${from}을 실린 곳마다 센 것` },
  ];
  return { week, films: films.length, works: works.length, read: read.length, people: people.length, list, silent: [...silent.values()], facts };
}

// 열 편 가운데 몇 편. 반올림해서 0이나 10이 되면 그대로 말하지 않습니다.
export function share(n, all) {
  const t = Math.round(n / all * 10);
  return t === 0 ? '한 편이 되지 않는 셈' : t === 10 ? '아홉 편이 넘는 셈' : pieces(t);
}
