// 영사기의 빛. 올라오는 이름마다 빛살이 하나씩 닿고, 먼지 하나가 이 대답이 읽은 글 한 편입니다.
// 출처를 밝히지 않은 AI에는 빛이 닿지 않습니다.
const LIGHT = '255,240,212';
const wave = (t, a, b) => .5 + .25 * Math.sin(t * a + b) + .25 * Math.sin(t * a * 1.7 + b * 2.3);
// 같은 이름에는 늘 같은 결이 나오게 합니다
export function dice(seed) { let s = (seed >>> 0) || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 1013904223 >>> 0) / 4294967296); }
export const grain = seed => { const r = dice(seed * 7919 + 17), cut = []; let p = 0; while (p < 1) { const w = .1 + r() * .3; cut.push([p, Math.min(1, p + w * (.55 + r() * .45)), .35 + r() * .65, .25 + r() * .9, r() * 6]); p += w; } return cut; };

/** 렌즈 (x, y)에서 빛살을 그립니다. beams: [{ x, y1, y2, power, cut }]. 빛은 이름을 조금 지나 꺼집니다 */
export function shine(g, { x, y, scale = 1 }, beams, t = 0, power = 1) {
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const b of beams) {
    if (b.power * power < .01) continue;
    const k = 1.55, end = x + (b.x - x) * k, h = b.y2 - b.y1, fill = g.createRadialGradient(x, y, 0, x, y, Math.hypot(b.x - x, b.haze ? 0 : (b.y1 + b.y2) / 2 - y) * k);
    for (const [at, a] of [[0, 1], [.05, .62], [.2, .38], [.45, .27], [.64, .2], [.8, .07], [1, 0]]) fill.addColorStop(at, `rgba(${LIGHT},${a})`);
    g.fillStyle = fill;
    for (const [p, q, a, s, o] of b.cut) {
      g.globalAlpha = Math.min(1, b.power * power * a * (.62 + .55 * wave(t, s, o)));
      g.beginPath(); g.moveTo(x, y - .8 * scale); g.lineTo(end, y + (b.y1 + h * p - y) * k); g.lineTo(end, y + (b.y1 + h * q - y) * k); g.lineTo(x, y + .8 * scale); g.fill();
    }
  }
  g.globalAlpha = power;
  for (const [r, a] of [[90, .16], [26, .5], [6, 1]]) { const glow = g.createRadialGradient(x, y, 0, x, y, r * scale); glow.addColorStop(0, `rgba(${LIGHT},${a})`); glow.addColorStop(1, `rgba(${LIGHT},0)`); g.fillStyle = glow; g.fillRect(x - r * scale, y - r * scale, 2 * r * scale, 2 * r * scale); }
  g.restore();
}

/** 화면 뒤에 까는 빛. shift()는 지금까지 올라간 거리입니다 */
export function lamp({ shift = () => scrollY, still = false } = {}) {
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d');
  if (!g) return { aim() {}, on() {} };
  canvas.id = 'beam'; canvas.setAttribute('aria-hidden', 'true'); document.body.prepend(canvas);
  let W = 0, H = 0, lens = { x: 0, y: 0, reach: 1 }, beams = [], dust = [], haze = [], power = 0, want = 0, last = 0, fixed = false, bar = 48, foot = 90;

  const fit = () => {
    const dpr = Math.min(1.5, devicePixelRatio || 1); W = innerWidth; H = innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    lens.x = W >= 900 ? W * .07 : -W * .06; lens.y = H * (W >= 900 ? .46 : .4); bar = document.querySelector('.top')?.offsetHeight || 48;
  };
  // 빛이 닿을 곳. 고정된 글이면 fix를 켭니다
  const aim = (nodes, { count = 40, fix = false, strong = 1 } = {}) => {
    fit(); fixed = fix; const up = fix ? 0 : shift();
    beams = [...nodes].flatMap((node, i) => {
      const range = document.createRange(); range.selectNodeContents(node);
      const lines = []; for (const r of range.getClientRects()) { if (r.width < 2) continue; const l = lines.at(-1); if (l && Math.abs(l.top - r.top) < r.height * .6) { l.left = Math.min(l.left, r.left); l.bottom = Math.max(l.bottom, r.bottom); } else lines.push({ left: r.left, top: r.top, bottom: r.bottom }); }
      const big = node.closest('.big') ? 1.35 : 1;
      return lines.map((r, n) => ({ x: r.left - 4, top: r.top + up, bottom: r.bottom + up, cut: grain(i * 31 + n), force: strong * big * (W < 900 ? 1.35 : 1), power: 0, y1: 0, y2: 0 }));
    });
    lens.reach = Math.max(80, Math.min(...beams.map(b => b.x), W * .6) - lens.x);
    const r = dice(count * 131 + beams.length); haze = grain(977).map(c => [c[0], c[1], c[2], c[3] * .3, c[4]]);
    dust = Array.from({ length: W < 900 ? Math.max(30, Math.min(80, count)) : Math.max(48, Math.min(220, count * 2)) }, () => ({ d: .1 + Math.sqrt(r()) * (W < 900 ? .88 : 1.05), a: r(), v: (.4 + r()) * .006, s: .6 + r() * r() * 2.2, o: r() * 6 }));
    if (still) { power = want; draw(4); }
  };
  const on = value => { want = value ? 1 : 0; if (still) { power = want; draw(4); } };

  function draw(t) {
    g.clearRect(0, 0, W, H);
    const up = fixed ? 0 : shift(), low = H - foot, x = lens.x + lens.reach;
    const live = beams.map(b => ({ ...b, y1: b.top - up, y2: b.bottom - up })).filter(b => b.y2 > bar - 40 && b.y1 < H + 40);
    for (const b of live) { const y = (b.y1 + b.y2) / 2; b.power = b.force * Math.max(0, Math.min(1, (y - bar) / 70)) * Math.max(0, Math.min(1, (low - y) / 110 + .25)); }
    shine(g, lens, [{ x, y1: bar, y2: low + foot * .4, power: .1, cut: haze, haze: true }, ...live], t, power);
    g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgb(${LIGHT})`;
    for (const m of dust) {
      const a = (m.a + t * m.v + .02 * Math.sin(t * .31 + m.o) + 9) % 1, end = bar + (low - bar) * a, d = m.d + .015 * Math.sin(t * .23 + m.o);
      const px = lens.x + (x - lens.x) * d, py = lens.y + (end - lens.y) * d, hit = live.reduce((k, b) => end > b.y1 - 6 && end < b.y2 + 6 ? Math.max(k, b.power) : k, 0);
      g.globalAlpha = Math.min(1, power * (.16 + hit * .84) * (.6 + .4 * Math.sin(t * 1.3 + m.o * 3)) * (d < 1 ? 1 : Math.max(0, 1 - (d - 1) * 5)));
      g.beginPath(); g.arc(px, py, m.s * (hit ? 1.15 : .8), 0, 7); g.fill();
    }
    g.restore();
  }
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(64, now - last); last = now;
    power += (want - power) * (1 - Math.exp(-dt / (want ? 260 : 60)));
    if (document.hidden || (power < .004 && !want)) { if (power) { power = 0; g.clearRect(0, 0, W, H); } return; }
    draw(now / 1000);
  }
  if (still) for (const kind of ['scroll', 'resize']) addEventListener(kind, () => requestAnimationFrame(() => draw(4)), { passive: true });
  else requestAnimationFrame(frame);
  return { aim, on };
}
