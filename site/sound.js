// 느리고 따뜻한 화음. 파일 없이 그 자리에서 만듭니다.
const CHORDS = [[73.42, 146.83, 220, 277.18, 329.63], [61.74, 146.83, 220, 293.66, 369.99], [49, 146.83, 246.94, 293.66, 369.99], [55, 164.81, 220, 293.66, 329.63]];
const BAR = 9;
let ctx, master, timer, bar = 0, at = 0;

function room() {
  const len = ctx.sampleRate * 4, hall = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = hall.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3; }
  const wet = ctx.createConvolver(); wet.buffer = hall;
  return wet;
}
function open() {
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain(); master.gain.value = 0;
  const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 760; tone.Q.value = .3;
  const sway = ctx.createOscillator(), depth = ctx.createGain();
  sway.frequency.value = .06; depth.gain.value = 220; sway.connect(depth).connect(tone.frequency); sway.start();
  const wet = room(), dry = ctx.createGain(); dry.gain.value = .6;
  open.into = tone; tone.connect(dry).connect(master); tone.connect(wet).connect(master); master.connect(ctx.destination);
}
function chord(notes, t) {
  notes.forEach((f, i) => {
    const g = ctx.createGain(), start = t + i * .35, peak = i ? .05 : .09;
    g.gain.setValueAtTime(0, start); g.gain.linearRampToValueAtTime(peak, start + 3.2); g.gain.setTargetAtTime(0, t + BAR - 1.5, 1.9);
    g.connect(open.into);
    for (const [type, cents] of [['triangle', -4], ['sine', 5]]) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = cents; o.connect(g); o.start(start); o.stop(t + BAR + 9); }
  });
}
function plan() { while (at < ctx.currentTime + BAR * 1.5) { chord(CHORDS[bar++ % CHORDS.length], at); at += BAR; } }

export async function sound(on) {
  if (on) {
    if (!ctx) open();
    await ctx.resume();
    if (!timer) { at = Math.max(at, ctx.currentTime + .1); plan(); timer = setInterval(plan, 3000); }
    master.gain.setTargetAtTime(.5, ctx.currentTime, 1.2);
  } else if (ctx) {
    clearInterval(timer); timer = 0;
    master.gain.setTargetAtTime(0, ctx.currentTime, .5);
    setTimeout(() => timer || ctx.suspend(), 2500);
  }
}
