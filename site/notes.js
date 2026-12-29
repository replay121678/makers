// 첫 화면의 각주 물결을 그리고, 손을 대거나 마우스를 올릴 때만 제목 목록을 받습니다.
const raw = document.querySelector('#tide-data');
const canvas = document.querySelector('#ink');
const tide = document.querySelector('#tide');
const peek = document.querySelector('#peek');
const tag = document.querySelector('#one');
const lead = document.querySelector('#lead');

if (raw && canvas && tide) {
  const { seed, red, lens } = JSON.parse(raw.textContent);
  const count = lens.length;
  const longs = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const c = lens.charCodeAt(i);
    longs[i] = 1.6 + (c < 58 ? c - 48 : c < 91 ? c - 55 : c - 61) * .17;
  }
  const home = new URL('..', import.meta.url).pathname;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const format = new Intl.NumberFormat('ko-KR').format;
  const { sin, PI, exp } = Math;
  const ease = t => t * t * (3 - 2 * t);

  let layout = '', rows = [], redBar = null, waveFn = () => 0;
  let notesMap = null, pending = null, failed = false, lastPt = null;
  let opening = null, revealed = false;

  // 이분 탐색 중에는 객체를 만들지 않고 끝 높이만 계산해 첫 그리기를 줄입니다.
  function measureHeight(small, W, nextRand) {
    let y = 0, k = 0, n = 0;
    while (n < count) {
      const size = small + Math.max(0, 6.6 - small) * exp(-k / 6);
      const inset = k < 9 ? .05 * W * (1 - k / 9) : 0;
      let x = inset ? inset : -nextRand() * 6 * size;
      let cols = 0;
      while (n < count && x < W - inset) {
        const width = longs[n] * size;
        if (cols && x + width > W - inset + (inset ? 0 : width * .6)) break;
        x += width + .9 * size;
        cols++;
        n++;
      }
      if (!inset && n < count && cols > 1) nextRand();
      y += size;
      k++;
    }
    return y;
  }

  function packRows(small, W, nextRand) {
    const list = [];
    let y = 0, n = 0;
    while (n < count) {
      const k = list.length;
      const size = small + Math.max(0, 6.6 - small) * exp(-k / 6);
      const inset = k < 9 ? .05 * W * (1 - k / 9) : 0;
      const line = [];
      let x = inset ? inset : -nextRand() * 6 * size;
      while (n < count && x < W - inset) {
        const width = longs[n] * size;
        if (line.length && x + width > W - inset + (inset ? 0 : width * .6)) break;
        line.push({ idx: n, x, size, width });
        x += width + .9 * size;
        n++;
      }
      if (!inset && n < count && line.length > 1) {
        const slack = Math.max(0, (W + nextRand() * 3 * size - x + .9 * size) / (line.length - 1));
        for (let i = 1; i < line.length; i++) line[i].x += i * slack;
      }
      list.push({ y, size, line });
      y += size;
    }
    return list;
  }

  function draw() {
    const W = canvas.clientWidth, depth = canvas.clientHeight;
    if (!W || !depth) return;
    const tagH = tag ? tag.offsetHeight : 0;
    const key = W + 'x' + depth + ':' + tagH;
    if (layout === key) return;
    layout = key;
    const phone = innerWidth <= 860;
    const ratio = Math.min(3, Math.max(1, devicePixelRatio || 1));
    canvas.width = Math.round(W * ratio);
    canvas.height = Math.round(depth * ratio);
    const g = canvas.getContext('2d');
    g.clearRect(0, 0, canvas.width, canvas.height);

    const swell = (phone ? .06 : .15) * depth;
    const wave = (x, y) => {
      const t = y / depth, far = t < .42 ? ease(t / .42) : ease((1 - t) / .58), u = x / W;
      return swell * far * (sin(2 * PI * (u * 1.25 - .17 + t * .12)) + .3 * sin(2 * PI * (u * 2.68 + .24 - t * .3)) + .12 * sin(2 * PI * (u * 5.4 + .4 - t * .2)));
    };
    waveFn = wave;
    redBar = null;

    if (!count) {
      rows = [];
      if (lead) lead.hidden = true;
      canvas.dataset.bars = '0';
      canvas.dataset.ready = '1';
      return;
    }

    let state = seed >>> 0;
    const random = () => ((state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296);
    let low = 1, high = 12, chosen = 6;
    for (let i = 0; i < 12; i++) {
      const small = (low + high) / 2, mark = state;
      const end = measureHeight(small, W, random);
      state = mark;
      if (end > depth) high = small;
      else low = small;
      chosen = small;
    }
    rows = packRows(chosen, W, random);

    let one = null, oneY = 0;
    if (red >= 0 && rows.length) {
      const rIdx = Math.min(rows.length - 1, Math.round(rows.length * (phone ? .2 : .34)));
      const row = rows[rIdx], at = W * (phone ? .5 : .76);
      const near = row.line.reduce((a, b) => Math.abs(b.x + b.width / 2 - at) < Math.abs(a.x + a.width / 2 - at) ? b : a);
      let own = null;
      for (const r of rows) {
        for (const item of r.line) if (item.idx === red) { own = item; break; }
        if (own) break;
      }
      if (own && own !== near) {
        const tmp = near.idx;
        near.idx = own.idx;
        own.idx = tmp;
      }
      one = near;
      oneY = row.y;
    }

    function bar(x, y, long, high) {
      const from = wave(x, y);
      g.setTransform(ratio, ratio * (wave(x + long, y) - from) / long, 0, ratio, x * ratio, (y + from) * ratio);
      g.fillRect(0, 0, long, high);
    }

    g.fillStyle = '#181713';
    for (const { y, line } of rows) {
      for (const item of line) {
        if (item === one) continue;
        g.globalAlpha = .72 + random() * .28;
        bar(item.x, y, item.width, Math.max(.8, item.size * .4));
      }
    }

    if (one) {
      const long = Math.max(phone ? 70 : 110, one.width);
      const x = Math.max(0, Math.min(W - long, one.x + (one.width - long) / 2));
      g.globalAlpha = 1;
      g.fillStyle = '#faf8f1';
      bar(x - 6, oneY - 5, long + 12, 14);
      g.fillStyle = '#c42a18';
      bar(x, oneY - 1, long, phone ? 4 : 5);
      redBar = { idx: one.idx, x, y: oneY, width: long };
      if (tag && lead) {
        const foot = x + long / 2;
        const tr = tide.getBoundingClientRect(), or = tag.getBoundingClientRect(), cr = canvas.getBoundingClientRect();
        const from = or.bottom - tr.top + 6;
        const to = cr.top - tr.top + oneY + wave(foot, oneY) - 2;
        lead.hidden = false;
        lead.style.left = (cr.left - tr.left + foot) + 'px';
        lead.style.top = from + 'px';
        lead.style.height = Math.max(0, to - from) + 'px';
      }
    } else if (lead) {
      lead.hidden = true;
    }

    canvas.dataset.bars = String(count);
    canvas.dataset.ready = '1';
  }

  function loadNotes() {
    if (notesMap) return Promise.resolve(notesMap);
    if (failed) return Promise.resolve(null);
    if (!pending) {
      pending = fetch(home + 'notes.json')
        .then(r => { if (!r.ok) throw Error(r.status); return r.json(); })
        .then(data => {
          const map = new Map();
          for (const [href, title, idx, serial] of data.notes || []) map.set(idx, { href, title, serial });
          notesMap = map;
          return map;
        })
        .catch(() => { failed = true; pending = null; return null; });
    }
    return pending;
  }

  function hit(px, py) {
    if (redBar) {
      const ry = redBar.y + waveFn(px, redBar.y);
      if (Math.abs(py - ry) <= 8 && px >= redBar.x - 2 && px <= redBar.x + redBar.width + 2) return redBar.idx;
    }
    let best = -1, bestDist = Infinity;
    for (const r of rows) {
      const dist = Math.abs(py - (r.y + waveFn(px, r.y)));
      if (dist > Math.max(4, r.size * .9) || dist >= bestDist) continue;
      for (const item of r.line) {
        if (px >= item.x - 2 && px <= item.x + item.width + 2) {
          best = item.idx;
          bestDist = dist;
          break;
        }
      }
    }
    return best;
  }

  function show(px, py) {
    lastPt = [px, py];
    if (!notesMap) {
      loadNotes().then(m => { if (m && lastPt) show(lastPt[0], lastPt[1]); });
      return;
    }
    const idx = hit(px, py);
    const info = idx >= 0 ? notesMap.get(idx) : null;
    if (info) {
      peek.textContent = format(info.serial) + ' ' + info.title;
      peek.hidden = false;
      canvas.style.cursor = 'pointer';
    } else {
      peek.hidden = true;
      canvas.style.cursor = 'default';
    }
  }

  const point = e => {
    const r = canvas.getBoundingClientRect(), p = e.touches?.[0] || e;
    return [p.clientX - r.left, p.clientY - r.top];
  };
  canvas.addEventListener('pointerenter', e => show(...point(e)));
  canvas.addEventListener('pointermove', e => show(...point(e)));
  canvas.addEventListener('pointerdown', e => {
    opening?.finish();
    show(...point(e));
  });
  canvas.addEventListener('touchstart', e => {
    opening?.finish();
    if (e.touches?.length) show(...point(e));
    else loadNotes();
  }, { passive: true });
  canvas.addEventListener('pointerleave', () => {
    lastPt = null;
    peek.hidden = true;
    canvas.style.cursor = 'default';
  });
  canvas.addEventListener('click', async e => {
    opening?.finish();
    const [px, py] = point(e);
    const m = await loadNotes();
    if (!m) return;
    const idx = hit(px, py);
    const info = idx >= 0 ? m.get(idx) : null;
    if (info && info.href.startsWith('/') && !info.href.startsWith('//')) location.assign(info.href);
  });

  draw();
  if (!still.matches && !revealed && tide.animate) {
    revealed = true;
    const drawn = Math.round(performance.now());
    const duration = Math.min(550, Math.max(100, 710 - drawn), Math.max(0, 930 - drawn));
    if (duration > 0) {
      opening = tide.animate([{ clipPath: 'inset(100% 0 0)' }, { clipPath: 'inset(0% 0 0)' }], { duration, easing: 'ease-out' });
      opening.finished.catch(() => {}).then(() => { opening = null; });
    }
  }
  document.fonts?.ready.then(draw);
  let frame;
  addEventListener('resize', () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(draw);
  });
}
