// SVG와 PNG 공유 그림은 화면에 글자를 놓을 때 쓴 이차 곡선을 그대로 따릅니다.
const widths = [4.9, 4.2, 5.4, 3.7, 4.6];
const x = 708, y = 29, scale = 1.1;

export function strokeSVG(paths, ink) {
  return `<g transform="translate(${x} ${y}) scale(${scale})" fill="none" stroke="${ink}" stroke-linecap="round" stroke-linejoin="round">` +
    paths.map(({d},i)=>`<path stroke-width="${widths[i%widths.length]}" d="${d}"/>`).join('') + '</g>';
}

// 양 끝이 둥근 선분까지의 거리로 가장자리 한 화소의 농도를 정합니다.
// 글자는 색인 1~10, 지문은 11~15입니다. 획이 겹치는 곳도 더 짙어지지 않습니다.
function segment(pixels, ax, ay, bx, by, radius) {
  const dx = bx-ax, dy = by-ay, square = dx*dx+dy*dy || 1;
  const outer = radius+.5, inner = radius-.5;
  const left = Math.floor(Math.min(ax,bx)-outer), right = Math.ceil(Math.max(ax,bx)+outer);
  const top = Math.floor(Math.min(ay,by)-outer), bottom = Math.ceil(Math.max(ay,by)+outer);
  for (let j=top; j<bottom; j++) for (let i=left; i<right; i++) {
    const px = i+.5-ax, py = j+.5-ay;
    const t = Math.max(0,Math.min(1,(px*dx+py*dy)/square));
    const d = (px-t*dx)**2+(py-t*dy)**2;
    if (d >= outer*outer) continue;
    const level = d <= inner*inner ? 5 : Math.round(5*(outer-Math.sqrt(d)));
    const at = j*1200+i;
    if (level && pixels[at]<10+level) pixels[at] = 10+level;
  }
}

export function drawStrokes(pixels, paths) {
  for (const [i,path] of paths.entries()) {
    const radius = widths[i%widths.length]*scale/2;
    // print.js의 M x y Q cx cy x y … 형식입니다.
    const points = path.d.match(/-?\d+/g).map(Number);
    let a = x+scale*points[0], b = y+scale*points[1];
    for (let j=2; j<points.length; j+=4) {
      const cx = x+scale*points[j], cy = y+scale*points[j+1];
      const ex = x+scale*points[j+2], ey = y+scale*points[j+3];
      const sx = a, sy = b;
      for (let k=1; k<=4; k++) {
        const t = k/4, u = 1-t;
        const px = u*u*sx+2*t*u*cx+t*t*ex, py = u*u*sy+2*t*u*cy+t*t*ey;
        segment(pixels,a,b,px,py,radius);
        a = px;
        b = py;
      }
    }
  }
}
