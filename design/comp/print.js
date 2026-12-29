// Coordinates are in a fingertip's own 420 by 520 frame. Only the name
// seeds the field, the growth of the ridges and the defects of the impression.
const PI=Math.PI, {sin,cos,atan2,hypot,abs,min,max}=Math
const limit=x=>max(0,min(1,x))
function seedOf(s) {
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

function field(name) {
  return ridgeField(seedOf(name))
}

function ridgeField(seed) {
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
function reducedField(f,scale) {
  return {...f, cx:f.cx*scale,cy:f.cy*scale,
    direction:(x,y)=>f.direction(x/scale,y/scale),
    edge:(x,y)=>f.edge(x/scale,y/scale)}
}

function engrave(f,scale=1) {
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

function surface(w,h){
  const c=document.createElement('canvas')
  c.width=w; c.height=h
  return c.getContext('2d',{willReadFrequently:true})
}

// Cache high resolution type, including the varying amount of ink at the
// shoulder of the glyph. The ridges themselves consist only of these glyphs.
function typecase(chars,ink,bleed,weights=[0,1,2]) {
  const em=48, size=72, cols=20
  const glyphs=new Map()
  const unique=[...new Set(chars)]
  const g=surface(cols*size,Math.ceil(unique.length*weights.length/cols)*size)
  g.fillStyle=g.strokeStyle=ink
  g.lineJoin='round'
  g.textAlign='center'
  for(const [i,c] of unique.entries()) {
    const forms=[]
    for(const k of weights){
      const idx=i*weights.length+forms.length,u=(idx%cols)*size,v=Math.floor(idx/cols)*size
      g.font=em+'px '+(k===0?'Gothic':'Heavy')
      const w=g.measureText(c).width/em
      const x=u+size/2,y=v+size/2+em*.34
      g.fillText(c,x,y)
      if(k>0){
        g.lineWidth=k===1?1.25:2.86+bleed
        g.strokeText(c,x,y)
      }
      forms.push({u,v,w})
    }
    glyphs.set(c,forms)
  }
  return {atlas:g.canvas,glyphs,em,size}
}

// A page has one registry even where two impressions meet. Each box is
// the actual ink in the type case with the two axes of its local baseline.
function register(binWidth=24){
  const bins=new Map()
  function apart(a,b){
    const u=abs(a.c*b.c+a.s*b.s),v=abs(a.c*b.s-a.s*b.c)
    const x=a.x-b.x,y=a.y-b.y
    const extra=a.layer===b.layer?0:1.1
    return abs(x*a.c+y*a.s)>=a.w+b.w*u+b.h*v+extra ||
      abs(y*a.c-x*a.s)>=a.h+b.h*u+b.w*v+extra ||
      abs(x*b.c+y*b.s)>=b.w+a.w*u+a.h*v+extra ||
      abs(y*b.c-x*b.s)>=b.h+a.h*u+a.w*v+extra
  }
  function visit(a,save) {
    const r=hypot(a.w,a.h)+1
    for(let j=Math.floor((a.y-r)/binWidth);j<=(a.y+r)/binWidth;j++)
      for(let i=Math.floor((a.x-r)/binWidth);i<=(a.x+r)/binWidth;i++){
        const k=i+1024*j
        if(save){
          if(!bins.has(k))bins.set(k,[])
          bins.get(k).push(a)
        }else if(bins.get(k)?.some(b=>!apart(a,b)))return true
      }
    return false
  }
  return {occupied:(a,word)=>visit(a,false)||word.some(b=>!apart(a,b)),save:a=>visit(a,true)}
}

function inkBounds({atlas,glyphs,size}){
  const pixels=atlas.getContext('2d').getImageData(0,0,atlas.width,atlas.height).data
  for(const forms of glyphs.values())for(const f of forms){
    let l=size,r=0,t=size,b=0
    for(let y=0;y<size;y++)for(let x=0;x<size;x++)
      if(pixels[4*((f.v+y)*atlas.width+f.u+x)+3]){
        l=min(l,x);r=max(r,x+1);t=min(t,y);b=max(b,y+1)
      }
    Object.assign(f,{x:(r+l-size)/2,y:(b+t-size)/2,hw:(r-l)/2,hh:(b-t)/2})
  }
}

// Reserve an entire word before touching the paper. A fork can shorten
// a ridge, but cannot take a letter away from either end of a word.
// Split at the vertical tangents in page coordinates. Trim both halves
// before reversing the return run so the reader can see where to resume.
function readingRuns(paths,angle,pitch,stagger=false){
  const runs=[]
  const margin=Math.ceil(.69*pitch/2.1)
  for(const line of paths){
    let start=0,direction=0
    for(let i=0;i<line.length;i++){
      const a=line[max(0,i-4)],b=line[min(line.length-1,i+4)]
      const dx=cos(angle)*(b.x-a.x)-sin(angle)*(b.y-a.y)
      const sign=direction&&abs(dx)<.115*hypot(b.x-a.x,b.y-a.y)?direction:dx<0?-1:1
      if((direction&&direction!==sign)||i===line.length-1){
        const offset=stagger?Math.round(.48*margin*sin(.18*line[0].x+.03*line[0].y)):0
        const run=line.slice(start?start+margin+offset:0,i===line.length-1?line.length:max(0,i-margin+offset))
        if(run.length>4)runs.push(direction<0?run.reverse():run)
        start=i
      }
      direction=sign
    }
  }
  return runs.sort((a,b)=>b.length-a.length)
}

function impress(canvas,author,space=()=>1,registry=register()){
  const {who,titles=[author.title]}=author, f=field(who)
  const {ink,mode}=canvas.dataset
  const macro=mode==='macro', near=mode==='near',sheet=!!canvas.closest('.leaf')
  const zoom=canvas.clientWidth/420
  // A dash between words belongs to both neighbours at a line break.
  const wordsOf=s=>s.trim().split(/(?<![-–—])\s+(?![-–—]\s)/u)
  const strings=author.names?.length?[author.names]:titles.map(s=>[...wordsOf(s),...(['type','small'].includes(mode)?[]:[who])].filter(Boolean))
  const unbroken=strings.every(line=>line.every(w=>w.length>36))
  const long=strings.every(line=>line.every(w=>Array.from(w).length>=13))
  const pitch=(unbroken?.39:long?.62:mode==='type'?.81:author.names?.88:macro?.885:1)*f.pitch/max(.36,min(1,canvas.clientWidth/(near?352:sheet?206:285)))
  const paths=engrave({...f,pitch}).sort((a,b)=>b.length-a.length)
  const fonts=typecase(strings.flat().flatMap(s=>Array.from(s)),ink,macro?-.65:-.3)
  const {atlas,glyphs,em,size}=fonts
  inkBounds(fonts)
  const ratio=min(5,max(3,Math.ceil(zoom*max(1.65,devicePixelRatio))))
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  canvas.width=420*ratio
  canvas.height=520*ratio
  const rand=generator(f.seed+13), phase=f.phase
  const angle=parseFloat(canvas.style.getPropertyValue('--turn'))*PI/180
  const ux=zoom*cos(angle), uy=zoom*sin(angle)
  const ox=canvas.offsetLeft,oy=canvas.offsetTop
  const pressure=(x,y)=>.67+.295*cos(.027*x+.013*y+phase)+.2*sin(.035*y+x*.013)+.1*sin(x*.117+y*.048+phase)
  const runs=readingRuns(paths,angle+(sheet?-5*PI/180:0),pitch,macro)
  const used=new Set(),starts=new Map()
  let total=0
  for(const [j,line] of runs.entries()){
    const words=strings[j%strings.length]
    const bias=rand()*.27-.12
    function compose(word,d,tracking){
      const plan=[]
      for(const letter of word){
        const at=line[Math.floor(d)]
        if(!at)return
        const force=limit(pressure(at.x,at.y)+bias)
        const style=macro?(force>.72?1:0):sheet?2:force>.61?2:force>.37?1:0
        const form=glyphs.get(letter)[style]
        const h=(.687+.135*force)*pitch
        const sy=h/em,sx=sy*(unbroken?.60:long?.73:macro?.93:.86)
        const advance=(form.w+tracking)*sx*em
        const mid=d+advance/4.2,i=Math.floor(mid),b=mid-i
        d+=advance/2.1
        if(d>line.length-1)return
        if(letter===' ')continue
        const q=line[i],r=line[i+1],a=line[max(0,i-2)],z=line[min(line.length-1,i+3)]
        const px=q.x+(r.x-q.x)*b, py=q.y+(r.y-q.y)*b
        const turn=angle-(sheet?5*PI/180:0)
        let t=atan2(z.y-a.y,z.x-a.x)
        if(cos(t+turn)<-.19)return
        if(cos(t+turn)<0)t=Math.sign(sin(t+turn))*PI/2-turn
        const c=cos(t+angle),s=sin(t+angle)
        const x=ox+ux*px-uy*py, y=oy+uy*px+ux*py
        const height=h*zoom
        if(abs(px)+h*.73>=210||abs(py)+h*.73>=260)return
        if(!sheet&&min(x,y,1280-x,800-y)<height*.73)return
        const coverage=space(x,y,height,canvas)
        if(coverage<.22)return
        const dx=form.x*sx*zoom,dy=form.y*sy*zoom
        const pad=.012*height+.034
        const edge=limit((1.06-f.edge(px,py)+.032*sin(.087*px+.146*py))/.22)
        const glyph={x:x+dx*c-dy*s,y:y+dx*s+dy*c,c,s,w:form.hw*sx*zoom+pad,h:form.hh*sy*zoom+pad,
          layer:canvas,px,py,t,form,sx,sy,alpha:coverage*(.31+.69*edge)*min(1,.58+.63*force)}
        if(registry.occupied(glyph,plan))return
        plan.push(glyph)
      }
      if(!plan.length)return
      const first=plan[0]
      if(starts.get(word)?.some(g=>{
        if(g.line===j)return false
        const x=first.x-g.x,y=first.y-g.y,unit=zoom*pitch
        return abs(x*first.c+y*first.s)<unit*.8&&abs(y*first.c-x*first.s)<unit*1.57
      }))return
      return {plan,d}
    }
    let index=j?Math.floor(rand()*words.length):0,d=rand()*pitch*.17,broken=false
    while(d<line.length-1){
      if(author.names){
        if(used.size>=words.length)break
        while(used.has(words[index%words.length]))index++
      }
      const word=words[index%words.length]
      const fit=compose(word,d,.071)||compose(word,d,.147)||(unbroken&&compose(word,d,.29))
      if(!fit){
        d+=pitch*(macro?.108:.16)
        if(broken)index++
        broken=true
        continue
      }
      if(broken&&word.length===1&&line.length-fit.d<pitch){
        d+=pitch*.15
        index++
        continue
      }
      broken=false
      if(author.names)used.add(word)
      else{
        if(!starts.has(word))starts.set(word,[])
        starts.get(word).push({...fit.plan[0],line:j})
      }
      for(const g of fit.plan){
        registry.save(g)
        const {t,sx,sy,px,py,form}=g
        ctx.globalAlpha=g.alpha
        ctx.setTransform(sx*ratio*cos(t),sx*ratio*sin(t),-sy*ratio*sin(t),sy*ratio*cos(t),(px+210)*ratio,(py+260)*ratio)
        ctx.drawImage(atlas,form.u,form.v,size,size,-size/2,-size/2,size,size)
      }
      window.recordWord?.(canvas,word)
      total++
      index++
      d=fit.d+pitch*(.12+.057*rand())
    }
  }
  atlas.width=0
  canvas.dataset.words=total
  canvas.dataset.kind=['whorl','loop','arch'][f.kind]
}

// The build process and browser share exactly the same name-seeded line field.
if(typeof module!=='undefined')module.exports={field,engrave,reducedField}
