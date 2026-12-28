import {publicUrl,allowed} from './public-jd.mjs';
import {lookup} from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import {existsSync} from 'node:fs';
import {mkdir,copyFile} from 'node:fs/promises';
import {resolve} from 'node:path';

// This is a transport fallback trigger, not a decision about job content.
export function enough(s=''){return s.replace(/\s/g,'').length>=80}
// Browser has no direct network path. Fetch each resource with a verified, pinned IPv4.
function router(initial,emit){
 const initialPoster=initial?.poster;
 let remaining=48000000,count=0;
 return async route=>{
  try{
   const req=route.request(),u=publicUrl(req.url());
   if(initial&&req.resourceType()==='document'&&u.href===initial.url){
    const body=initial.html;initial=null;
    return await route.fulfill({contentType:'text/html; charset=utf-8',body});
   }
   if(++count>260||remaining<=0||!['GET','HEAD'].includes(req.method())||['media','font'].includes(req.resourceType()))return await route.abort();
   const {address}=await lookup(u.hostname,{family:4});
   if(!allowed(address))return await route.abort();
   const h=req.headers();
   const headers={'user-agent':h['user-agent']||'JD-Lens','accept':h.accept||'*/*','accept-encoding':'identity','accept-language':'ko-KR,ko;q=0.9'};
   for(const k of ['referer','origin','rsc','next-router-state-tree'])if(h[k])headers[k]=h[k];
   if(initialPoster&&req.resourceType()==='image'){
     headers.accept='image/*';
     headers.referer='https://www.saramin.co.kr/';
     headers['user-agent']='JD-Lens/1.0';
   }
   const fetchOnce=()=>new Promise((ok,fail)=>(u.protocol==='https:'?https:http).get(u,{
    headers,agent:false,family:4,lookup:(_,o,cb)=>cb(null,address,4),signal:AbortSignal.timeout(req.resourceType()==='script'?4000:10000)
   },ok).on('error',fail));
   let res;
   for(let attempt=1;attempt<=3;attempt++){
     try{res=await fetchOnce();break}
     catch(e){
       if(attempt===3||!initialPoster||req.resourceType()!=='image'||!['ECONNRESET','ETIMEDOUT','ABORT_ERR','EAI_AGAIN'].includes(e.code))throw e;
       emit('render','공고 이미지 재요청 중 '+(attempt+1)+'/3');
     }
   }
   const chunks=[];let size=0;
   for await(const b of res){
    remaining-=b.length;size+=b.length;
    if(size>9000000||remaining<0)throw Error();
    chunks.push(b);
   }
   const rh={...res.headers};
   for(const k of ['transfer-encoding','connection','content-length','set-cookie','alt-svc','report-to','nel'])delete rh[k];
   await route.fulfill({status:res.statusCode,headers:rh,body:Buffer.concat(chunks)});
  }catch(e){if(route.request().resourceType()==='document')console.warn('document',e.code||e.name);await route.abort().catch(()=>{})}
 };
}
async function recognize(shots,emit){
 const {createWorker}=await import('tesseract.js');
 const langPath=resolve('workspace/ocr');
 await mkdir(langPath,{recursive:true});
 for(const lang of ['kor','eng']){
   const name=lang+'.traineddata.gz';
   await copyFile(resolve('node_modules/@tesseract.js-data',lang,'4.0.0_best_int',name),resolve(langPath,name));
 }
 const worker=await createWorker(['kor','eng'],1,{langPath,cacheMethod:'none'});
 let timeout;
 try{
  let output='';
  for(const [i,shot] of shots.entries()){
   emit('ocr','인식 중 '+(i+1)+' / '+shots.length);
   const {data}=await Promise.race([worker.recognize(shot),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('OCR timeout')),18000)})]);
   clearTimeout(timeout);
   output+='\n'+data.text;

  }
  return output;
 }finally{clearTimeout(timeout);await worker.terminate()}
}
export async function rendered(url,emit,initial){
 const {chromium}=await import('playwright-core');
 const browser=await chromium.launch({headless:true,chromiumSandbox:true,
   channel:existsSync(chromium.executablePath())?undefined:'chrome',
   proxy:{server:'http://127.0.0.1:1',bypass:'<-loopback>'},
   args:['--disable-background-networking','--disable-quic','--force-webrtc-ip-handling-policy=disable_non_proxied_udp'],
   env:Object.fromEntries(['PATH','HOME','LANG','TMPDIR','SystemRoot'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]))});
 const timer=setTimeout(()=>browser.close().catch(()=>{}),45000);
 let title='',shots=[];
 try{
  const context=await browser.newContext({locale:'ko-KR',viewport:{width:1280,height:960},serviceWorkers:'block',acceptDownloads:false});
  await context.route('**/*',router(initial,emit));
  await context.routeWebSocket('**/*',ws=>ws.close());
  const page=await context.newPage();
  page.setDefaultTimeout(5000);
  await page.goto(initial?.url||url,{waitUntil:'commit',timeout:15000});
  await page.waitForLoadState('domcontentloaded',{timeout:10500}).catch(()=>{});
  await page.waitForLoadState('networkidle',{timeout:5000}).catch(()=>{});
  title=initial?.heading||await page.title();
  if(initial?.poster)await page.waitForFunction(()=>Array.from(document.images).every(img=>img.complete),null,{timeout:22000}).catch(()=>{});
  if(/captcha|표시 제한|접근 제한/i.test(title))throw Error();
  for(let i=0;i<5;i++){await page.mouse.wheel(0,750);await page.waitForTimeout(220)}
  await page.waitForTimeout(1000);
  const frames=page.frames().slice(0,15);
  const texts=await Promise.all(frames.map(f=>f.locator('body').innerText({timeout:1300}).catch(()=>'')));
  const best=[...new Set(texts.filter(Boolean))].join('\n');
  emit('render',title.slice(0,65)+' · 프레임 '+frames.length+'개 · 업무 '+(best?.length||0)+'자');
  const imageFrames=[];
  await Promise.all(frames.map(async f=>{
   const list=await f.locator('img').evaluateAll(all=>all.map((e,i)=>({i,w:e.naturalWidth,h:e.naturalHeight,visible:e.clientWidth>300})).filter(x=>x.visible&&x.w>=420&&x.h>=300)).catch(()=>[]);
   for(const img of list)imageFrames.push({...img,frame:f});
  }));
  // 이미지형이면 본문 분량이 충분해도 인식 결과를 함께 쓴다.
  if(enough(best)&&!initial?.poster&&!imageFrames.length)return title+'\n'+best;
  title+='\n'+best;
  if(/로봇이 아닙니다|captcha|접근이 제한/i.test(texts[0]))throw Error();
  const images=imageFrames;
  emit('ocr','이미지 '+images.length+'개 확인'+(enough(best)?' · 본문도 있음':' · 본문 부족')+' · 인식 시작');
  for(const {frame,i} of images.sort((a,b)=>b.h-a.h).slice(0,5)){
   const pieces=await frame.locator('img').nth(i).evaluate((img,max)=>{
    const w=Math.min(1400,img.naturalWidth),h=Math.round(w*img.naturalHeight/img.naturalWidth);
    const chunks=[];
    for(let y=0;y<h&&chunks.length<max;y+=1450){
     const c=document.createElement('canvas');c.width=w;c.height=Math.min(1500,h-y);
     const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,w,c.height);
     ctx.drawImage(img,0,-y,w,h);chunks.push(c.toDataURL().split(',')[1]);
    }
    return chunks;
   },6-shots.length).catch(()=>[]);
   if(!pieces.length&&frame===page.mainFrame()){
     // Cross-origin posters cannot be read via canvas. Capture the rendered bounds.
     const box=await frame.locator('img').nth(i).boundingBox();
     if(box){
       const scroll=await page.evaluate(()=>({x:scrollX,y:scrollY}));
       const cdp=await context.newCDPSession(page);
       for(let y=0;y<box.height&&shots.length<6;y+=1250){
         const clip={x:Math.max(0,box.x+scroll.x),y:Math.max(0,box.y+scroll.y+y),width:Math.min(1800,box.width),height:Math.min(1300,box.height-y),scale:Math.min(2,1400/box.width)};
         const {data}=await cdp.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip});
         shots.push(Buffer.from(data,'base64'));
       }
     }
   }
   shots.push(...pieces.map(x=>Buffer.from(x,'base64')));
   if(shots.length>=6)break;
  }
  if(!shots.length){
   const cdp=await context.newCDPSession(page);
   const {cssContentSize}=await cdp.send('Page.getLayoutMetrics');
   for(let y=0;y<cssContentSize.height&&shots.length<6;y+=1140){
    const clip={x:0,y,width:1280,height:Math.min(1200,cssContentSize.height-y),scale:1};
    const {data}=await cdp.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip});
    shots.push(Buffer.from(data,'base64'));
   }
  }
 }catch(e){if(!shots.length)throw e}finally{clearTimeout(timer);await browser.close()}
 const text=await recognize(shots,emit);
 const clean=text.replace(/[ \t]+/g,' ').trim();
 emit('ocr','인식 '+text.length+'자 · 본문 확인 필요');
 return [title,clean].filter(Boolean).join('\n').trim();
}
