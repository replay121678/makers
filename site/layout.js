// measure는 글꼴 크기가 1일 때의 너비입니다. 글꼴과 화면 크기만 주면 같은 자리에 놓입니다.
export function measureWith(c) {
  c.font = '900 100px "Noto Serif KR"';
  const cache = new Map();
  return text => {
    if (!cache.has(text)) cache.set(text, c.measureText(text).width / 100);
    return cache.get(text);
  };
}

// 앞에서 j번째 낱말까지 k줄로 놓는 방법 중 줄 길이가 고른 것을 남깁니다.
// 같은 길이이면 아랫줄이 더 긴 쪽을 고릅니다.
export function typeset(text, width, height, measure, phone) {
  const words = text.trim().split(/\s+/), goal = phone ? 46 : 62;
  const space = measure(' '), lengths = [0];
  for (const word of words) lengths.push(lengths.at(-1) + measure(word) + space);
  let prev = [{cost:0, lines:[], max:0}], best;
  for (let k = 1; k <= Math.min(words.length, 7); k++) {
    const next = [];
    for (let j = k; j <= words.length; j++) {
      for (let i = k-1; i < j; i++) {
        const p = prev[i];
        if (!p) continue;
        const w = lengths[j] - lengths[i] - space;
        const cost = p.cost + w*w + 3*Math.max(0,(p.last || 0)-w)**2;
        if (!next[j] || cost < next[j].cost)
          next[j] = {cost, last:w, max:Math.max(w,p.max), lines:[...p.lines, words.slice(i,j).join(' ')]};
      }
    }
    prev = next;
    const {lines,max} = next[words.length];
    const size = Math.min(width/max, phone ? 62 : 112, height/(k*1.12));
    if (!best || size > best.size*1.02 || (k===3 && best.lines.length===2 && size>=best.size*.92))
      best = {lines, size, width:max*size};
    if (size >= goal) break;
  }
  if (best.size < goal*.65) {
    const {blocks, size} = stack([text], width, height, measure, goal);
    if (size > best.size*1.1) best = {lines:blocks[0].lines, size, width:blocks[0].width*size};
  }
  return best;
}

export function wrap(text, limit, measure) {
  const lines = [];
  let line = '';
  for (const word of text.trim().split(/\s+/)) {
    const next = line ? line+' '+word : word;
    if (measure(next) <= limit) { line = next; continue; }
    if (line) lines.push(line);
    line = '';
    for (const ch of word) {
      if (line && measure(line+ch) > limit) { lines.push(line); line = ''; }
      line += ch;
    }
  }
  lines.push(line);
  // 짧은 마지막 줄에 앞줄 끝의 낱말을 옮겨 길이를 맞춥니다.
  for (let i = lines.length-1; i > 0; i--) {
    const words = lines[i-1].split(' ');
    while (words.length>1) {
      const next = words.at(-1)+' '+lines[i];
      if (measure(next)>limit || measure(next)>=measure(lines[i-1])) break;
      words.pop();
      lines[i-1] = words.join(' ');
      lines[i] = next;
    }
  }
  return lines;
}

// 손에 닿을 문장부터 쌓습니다. 링크로 쓰면 한 문장마다 최소 44px을 둡니다.
export function stack(texts, width, height, measure, max, min = 0) {
  let low = 0, high = max, best;
  for (let n = 0; n < 14; n++) {
    const size = (low+high)/2;
    const blocks = texts.map((text,i) => {
      const lines = wrap(text, width/size, measure);
      return {i,lines,width:Math.max(...lines.map(measure)), height:Math.max(min,(lines.length*1.14+.42)*size)};
    });
    if (blocks.reduce((a,b) => a+b.height,0) <= height && blocks.every(b => b.width*size <= width)) {
      best = {size,blocks}; low = size;
    } else high = size;
  }
  best.blocks.sort((a,b) => a.width-b.width);
  return best;
}

export function drop(x, standing, gap, deep) {
  if (!standing.length) return [deep,(x*7%9)-4];
  const cap = d => deep * (1-Math.exp(-d/deep));
  let l = -Infinity, r = Infinity;
  for (const v of standing) {
    if (v <= x && v > l) l = v;
    if (v >= x && v < r) r = v;
  }
  if (!isFinite(l) || !isFinite(r)) {
    const d = Math.max(0,Math.min(x-l,r-x)-gap*.55);
    return [cap(d*1.5),d ? (isFinite(l) ? 1 : -1)*Math.min(34,d*.22) : 0];
  }
  const free = Math.max(0,r-l-gap*1.05), t = (x-l)/(r-l || 1);
  return [cap(free*1.05*(4*t*(1-t))**.8),Math.max(-32,Math.min(32,free*.26*(1-2*t)))];
}

// 줄마다 띄어쓰기가 달라도 윗글자가 바로 아래 글자를 뚫고 지나가지 않게 합니다.
export function positions({glyphs,size,gap,deep}, standing) {
  const moves = glyphs.map(g => drop(g.x,standing,gap,deep));
  for (let i=glyphs.length-1; i>=0; i--) {
    const g = glyphs[i];
    for (let j=i+1; j<glyphs.length; j++) {
      const below = glyphs[j], dy = below.bottom-g.bottom;
      if (dy > size*1.2) break;
      if (dy && Math.abs(g.x-below.x) < size*.85)
        moves[i][0] = Math.min(moves[i][0], moves[j][0]+size*.12);
    }
  }
  return moves;
}

export function stage(text, count, width, height, top, foot, measure) {
  const phone = width < 700;
  const ground = Math.min(height*(phone ? .76 : .755), foot - (phone ? 74 : 96));
  const tall = Math.min(phone ? 170 : 300, height*(phone ? .21 : .34), (ground-top)*.62);
  const palm = ground - tall;
  // 글자를 따로 움직이므로 글자 사이 커닝을 제외한 실제 배치 폭으로 계산합니다.
  const glyphWidth = s => [...s].reduce((n,c) => n+measure(c),0);
  const set = typeset(text,width-(phone ? 40 : 144),palm-top,glyphWidth,phone);
  const glyphs = [];
  set.lines.forEach((line,i)=>{
    let left = (width-set.width)/2;
    for (const ch of line) {
      const w = measure(ch)*set.size;
      if (ch!==' ') glyphs.push({ch,left,x:left+w/2,bottom:palm-(set.lines.length-i-1)*set.size*1.12});
      left += w;
    }
  });
  const most = Math.max(1, Math.floor((width-8)/44));
  const n = Math.min(count, most, Math.max(1,Math.round(set.width/Math.max(44,tall*.19))));
  const gap = Math.max(44,set.width/n);
  return {...set,glyphs,n,gap,palm,tall,ground,deep:Math.max(tall*.4,tall-set.size*.75)};
}
