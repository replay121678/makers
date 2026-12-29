// Coordinates are in a fingertip's own 420 by 520 frame. Only the address key
// seeds the field, the growth of the ridges and the defects of the impression.
const PI=Math.PI, {sin,cos,atan2,hypot,abs,min,max}=Math
const limit=x=>max(0,min(1,x))
export function seedOf(s) {
  let n=2166136261
  for (const c of s) n=Math.imul(n^c.codePointAt(0),16777619)
  return n>>>0
}
function generator(n) {
  return function () {
    n=(Math.imul(n,1664525)+1013904223)>>>0
    return n/4294967296
  }
}

export function ridgeField(seed) {
  const rand=generator(seed)
  const kind=seed%3, sign=rand()<.5?-1:1
  const cx=rand()*51-25, cy=-68+rand()*60
  const tilt=(rand()-.5)*.43
  const dx=100+rand()*41, dy=62+rand()*58
  const phase=rand()*2*PI, lean=rand()*.21
  const split=13+rand()*34, pitch=10.5+rand()*.85
  // A line field has period pi. A half-turn around a core and an opposite
  // half-turn around a delta give one return and three outgoing branches.
  function direction(px,py) {
    const x=sign*(px-cx+(py-cy)*tilt), y=py-cy
    const wave=sin(x*.038+phase+sin(y*.034))*cos(y*.019)*.053 +
       .024*sin(x*.087+y*.074+phase)+.012*cos(y*.163-x*.135)
    let a
    if (kind===0) { // whorl, with two slightly separated cores
      const top=atan2(y+split,x+split*.63)
      const bottom=atan2(y-split,x-split*.63)
      a=.5*(top+bottom-atan2(py-dy,x+dx)-atan2(py-dy+14,x-dx))
      a+=.85*atan2(x,159)*limit((dy-py+100)/160)+.115*cos(y*.02+phase)
      const twist=(.79+.28*sin(phase))*Math.exp(-((x/81)**2+(y/93)**2))
      a+=twist-.078+lean*.23
    } else if (kind===1) { // open loop
      a=.5*(atan2(y,x)-atan2(py-dy,x+dx))
      a+=1.32*atan2(x,119)*limit((dy-py+152)/190)-lean-.1
      a+=.23*limit((py-dy+28)/155)
    } else { // tented or plain arch
      const width=64+split*1.7+.1*abs(y)
      a=atan2(x+26*sin(y/120),width*.53) * (1.33+lean) *
          Math.exp(-.5*((x/160)**2+((y-55)/139)**2))
      a-=.19*cos((y+x*.43)/107+phase)
    }
    // Compress the sides, stretch the vertical turns and undo the shear.
    return atan2(1.17*sin(a),sign*cos(a)-1.17*tilt*sin(a)) + wave
  }
  function edge(x,y) {
    const r=hypot((x+sin(y/81+phase)*6)/(191+y*.048),(y+3)/236)
    return r+.021*cos(x*.043+y*.017+phase)+.019*sin(y*.052+phase)+.014*cos(x*.12-y*.065)
  }
  return {cx,cy,direction,edge,pitch,seed,kind,phase}
}

// Optical sizes. Use the same core, deltas and line field at every
// distance, sampling fewer ridges when the gap would fall below a pixel.
export function reducedField(f,scale) {
  return {...f, cx:f.cx*scale,cy:f.cy*scale,
    direction:(x,y)=>f.direction(x/scale,y/scale),
    edge:(x,y)=>f.edge(x/scale,y/scale)}
}

export function engrave(f,scale=1) {
  // Grow streamlines outwards from both sides of earlier ridges. End in
  // a fork if a neighbour converges, or start a new island when they part.
  const paths=[], cells=new Map(), gap=f.pitch
  const key=(x,y)=>Math.floor(x/gap)+64*Math.floor(y/gap)
  const rand=generator(f.seed+277)
  const spacing=(x,y)=>gap*(1+.044*sin(x/37+f.phase)+.036*cos(y/47))
  function near(x,y) {
    let dist=gap*gap*4, point
    const k=key(x,y)
    for(let j=-64;j<=64;j+=64) for(let i=-1;i<=1;i++) {
      const bucket=cells.get(k+i+j)
      if (!bucket) continue
      for (const p of bucket) {
        const d=(x-p.x)**2+(y-p.y)**2
        if (d<dist) {point=p;dist=d}
      }
    }
    return {dist:Math.sqrt(dist),point}
  }
  function grow(x,y) {
    if(f.edge(x,y)>1.02 || near(x,y).dist<spacing(x,y)*.96) return
    const line=[{x,y}]
    let closed=false
    function walk(step) {
      let a=f.direction(x,y)
      for(let i=0;i<970;i++) {
        const last=line[step>0 ? line.length-1 : 0]
        const t=f.direction(last.x+step*cos(a)*.45,last.y+step*sin(a)*.45)
        a=t+(cos(a-t)<0?PI:0)
        const p={x:last.x+step*cos(a),y:last.y+step*sin(a)}
        if(f.edge(p.x,p.y)>1.08) break
        const nearest=near(p.x,p.y)
        if (nearest.dist<.72*spacing(p.x,p.y)) {
          if (i>5 && rand()<.74) {
            // Bend into the next ridge over the last two letter widths.
            const other=nearest.point
            const n=min(i,10)
            for(let j=0;j<n;j++){
              const q=line[step>0?line.length-1-j:j]
              const amount=.68*(1-j/n)**2
              q.x+=(other.x-p.x)*amount
              q.y+=(other.y-p.y)*amount
            }
          }
          break
        }
        for(let j=step>0?0:20;j<(step>0?line.length-20:line.length);j+=3) {
          if ((line[j].x-p.x)**2+(line[j].y-p.y)**2<.52*gap*gap) {
            closed=true; break
          }
        }
        if(closed) break
        if(step>0) line.push(p)
        else line.unshift(p)
      }
    }
    walk(2.1)
    if (!closed) walk(-2.1)
    if (line.length<9) return
    if(line.at(-1).x<line[0].x) line.reverse()
    for (const p of line) {
      const k=key(p.x,p.y)
      if(!cells.has(k)) cells.set(k,[])
      cells.get(k).push(p)
    }
    paths.push(line)
  }
  grow(f.cx-1,f.cy-14)
  function branch(from) {
    for (let j=from;j<paths.length;j++) {
      const line=paths[j]
      for(let side of [-1,1]) {
        for(let i=1+Math.floor(rand()*6);i<line.length-1;i+=5) {
          const p=line[i], t=f.direction(p.x,p.y)+PI/2
          const d=side*spacing(p.x,p.y)*(1+rand()*.052)
          grow(p.x+cos(t)*d,p.y+sin(t)*d)
        }
      }
    }
  }
  branch(0)
  for(let y=-230*scale;y<236*scale;y+=8) for(let x=-187*scale;x<190*scale;x+=8) grow(x,y)
  return paths
}
