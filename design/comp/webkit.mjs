// Talk to the installed Windows Playwright WebKit directly when the npm
// driver isn't installed. No server, profile or dependency installation.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {existsSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {setTimeout as delay} from 'node:timers/promises'

// 환경 변수가 없으면 Playwright가 늘 설치하는 자리를 봅니다. 예약 작업에는 환경 변수가 없습니다.
export function findWebKit(env = process.env) {
  if (env.PLAYWRIGHT_WEBKIT_EXECUTABLE_PATH) return env.PLAYWRIGHT_WEBKIT_EXECUTABLE_PATH
  const root = env.PLAYWRIGHT_BROWSERS_PATH || env.LOCALAPPDATA && join(env.LOCALAPPDATA, 'ms-playwright')
  const file = root && join(root, 'webkit-2248', 'Playwright.exe')
  return file && existsSync(file) ? file : ''
}
export async function pipeWebKit(scale) {
  const executable = findWebKit()
  if (!executable) throw Error('WebKit을 찾지 못했습니다. PLAYWRIGHT_BROWSERS_PATH를 적어 주십시오')
  const child = spawn(executable, ['--inspector-pipe', '--headless', '--no-startup-window'], {
    windowsHide:true, stdio:['ignore','ignore','inherit','pipe','pipe'],
    env:{...process.env, CURL_COOKIE_JAR_PATH:join(tmpdir(), 'press-' + process.pid + '.db')}
  })
  await once(child,'spawn')
  let next=0, buffer='', pageProxyId, targetId, here=''
  const pending = new Map(), targets = new Map()
  let onTarget
  function receive(packet) {
    const {id, result, error, method, params} = packet
    if (method==='Target.dispatchMessageFromTarget') return receive(JSON.parse(params.message))
    if (method==='Target.targetCreated') {
      const info=params.targetInfo
      if (info.type==='page') {
        targets.set(packet.pageProxyId,info.targetId)
        if (packet.pageProxyId===pageProxyId) {
          targetId=info.targetId
          onTarget?.()
        }
      }
      if (info.isPaused) send('Target.resume',{targetId:info.targetId},packet.pageProxyId)
    }
    // 쪽이 바뀌거나 죽으면 그 쪽에 보낸 물음에는 답이 오지 않습니다. 기다리지 않고 바로 알립니다.
    if (method==='Target.targetDestroyed' || method==='Target.targetCrashed') {
      for (const [lost,{to}] of pending) if (to===params.targetId) receive({id:lost,error:Error(method==='Target.targetCrashed' ? '쪽이 죽었습니다' : '쪽이 바뀌었습니다')})
    }
    if (pending.has(id)) {
      const {resolve,reject,timer,label}=pending.get(id)
      clearTimeout(timer)
      pending.delete(id)
      if (error) reject(Error(label+' '+error.message+' '+here))
      else resolve(result)
    }
  }
  child.stdio[4].setEncoding('utf8').on('data', data => {
    const messages=(buffer+data).split('\0')
    buffer=messages.pop()
    for (const message of messages) receive(JSON.parse(message))
  })
  let exited
  child.once('exit',(code,signal)=>{
    exited=Error('WebKit 종료 '+(signal ?? code))
    for(const [id,{label}] of pending) {
      if (label==='Playwright.close' && code===0) receive({id})
      else receive({id,error:exited})
    }
  })
  function send(method,params={},proxy,ms=60000) {
    if (exited) return Promise.reject(exited)
    const id=++next
    const reply=new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{pending.delete(id); reject(Error('Timeout '+method+' '+here))},ms)
      pending.set(id,{resolve,reject,timer,label:method,to:proxy==='inside' ? targetId : undefined})
    })
    const packet={id,method,params}
    if (proxy==='inside') {
      send('Target.sendMessageToTarget',{targetId,message:JSON.stringify(packet)}, pageProxyId)
        .catch(error=>receive({id,error}))
    } else {
      child.stdio[3].write(JSON.stringify({...packet,pageProxyId:proxy})+'\0')
    }
    return reply
  }
  const page=(method,params,ms)=>send(method,params,'inside',ms)
  async function evaluate(expression,ms) {
    const {result,wasThrown}=await page('Runtime.evaluate',{expression,returnByValue:true},ms)
    if (wasThrown) throw Error(result.description)
    return result.value
  }
  await send('Playwright.enable')
  const {browserContextId}=await send('Playwright.createContext')
  return {
    async open(url,options={}) {
      const width=options.width || 1280
      const height=options.height || 800
      here=url
      if (pageProxyId) await send('Target.close',{targetId,runBeforeUnload:false},pageProxyId)
      ;({pageProxyId}=await send('Playwright.createPage',{browserContextId}))
      // createPage 응답과 targetCreated 통지는 어느 쪽이든 먼저 올 수 있습니다.
      targetId=targets.get(pageProxyId)
      if (!targetId) await new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>{onTarget=null; reject(Error('Timeout Target.targetCreated'))},60000)
        onTarget=()=>{clearTimeout(timer); onTarget=null; resolve()}
      })
      await send('Emulation.setDeviceMetricsOverride',{width,height,fixedLayout:false,deviceScaleFactor:scale},pageProxyId)
      if (options.noJS) await send('Emulation.setJavaScriptEnabled',{enabled:false},pageProxyId)
      await page('Page.enable')
      await page('Runtime.enable')
      if (options.init) await page('Page.setBootstrapScript',{source:options.init})
      const {frameTree}=await page('Page.getResourceTree')
      await send('Playwright.navigate',{url,pageProxyId,frameId:frameTree.frame.id})
      for (let i=0, lost=0;i<500;i++) {
        await delay(60)
        // 쪽을 여는 사이에 묻히는 물음이 있어 짧게 기다리고 다시 묻습니다. 여섯 번 잇따르면 멈춘 것으로 봅니다.
        const status=await evaluate(options.ready||"document.readyState==='complete'",8000).then(v=>{lost=0; return v},e=>{
          if (/쪽이 죽었습니다/.test(e.message) || ++lost>5 || !/^Timeout|쪽이 바뀌었습니다/.test(e.message)) throw e
        })
        if (status===true) return
        if (status) throw Error(status)
      }
      throw Error('Page did not finish: '+await evaluate('location.href+" "+document.body?.innerText?.slice(0,128)'))
    },
    evaluate,
    async png(width,height) {
      const {dataURL}=await page('Page.snapshotRect',{x:0,y:0,width,height,coordinateSystem:'Viewport'})
      return Buffer.from(dataURL.split(',')[1],'base64')
    },
    async close() { await send('Playwright.close') }
  }
}

// 꾸러미를 설치할 수 없는 오프라인 시험판도 같은 SVG와 저장소 글꼴을 씁니다.
export async function previewCards(font) {
  const browser=await pipeWebKit(1)
  try {
    await browser.open('about:blank',{width:1200,height:630})
    await browser.evaluate(`(()=>{
      document.body.style.margin='0'
      const face=new FontFace('Gothic A1 ExtraBold','url(data:font/ttf;base64,${font.toString('base64')})',{weight:'800'})
      document.fonts.add(face)
      face.load().then(()=>window.loaded=true,()=>window.loaded=false)
    })()`)
    for(let i=0;i<100;i++){
      const loaded=await browser.evaluate('window.loaded')
      if(loaded) return {
        close:browser.close,
        async draw(svg) {
          await browser.evaluate('document.body.innerHTML='+JSON.stringify(svg)+';document.body.offsetWidth')
          return browser.png(1200,630)
        }
      }
      if(loaded===false) break
      await delay(50)
    }
    throw Error('Gothic A1 800 글꼴을 열지 못했습니다.')
  } catch(e) {
    await browser.close()
    throw e
  }
}
