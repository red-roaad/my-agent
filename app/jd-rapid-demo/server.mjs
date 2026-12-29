import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {analyze} from './web-analysis.mjs';
if(existsSync('.env'))process.loadEnvFile('.env');
const evaluation=process.env.JD_EVAL==='1';
const port=evaluation?4174:4173;
const host='127.0.0.1:'+port, origin='http://'+host;
const pages={'/':['index.html','text/html'],'/example':['example.json','application/json']};
let busy=false,posterCache;
import {extract,publicUrl} from './public-jd.mjs';
import {rendered} from './render-jd.mjs';
import {cleanOcrText,localDutyStatus,mergePreviewLines,previewDecision} from './preview-duty.mjs';
createServer(async(req,res)=>{
 const stream=req.headers.accept==='application/x-ndjson';
 const emit=(step,message)=>{if(stream)res.write(JSON.stringify({step,message})+'\n')};
 const send=(code,data)=>{if(res.headersSent)return res.end(JSON.stringify({...data,status:code})+'\n');res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data))};
 if(req.headers.host!==host)return send(403,{});
 if(req.method==='GET'&&Object.hasOwn(pages,req.url)){
   const [file,type]=pages[req.url];
   res.writeHead(200,{'Content-Type':type+'; charset=utf-8','X-Frame-Options':'DENY'});
   return res.end(await readFile('web/'+file));
 }
 if(req.method!=='POST'||!['/analyze','/preview'].includes(req.url)||req.headers.origin!==origin||req.headers['content-type']!=='application/json')return send(403,{});
 if(busy)return send(409,{error:'다른 공고를 분석하고 있습니다.'});
 busy=true;
 try{
   let raw='';req.setEncoding('utf8');
   for await(const chunk of req){raw+=chunk;if(raw.length>600000)return send(413,{error:'본문을 60,000자 이내로 줄여 주세요.'})}
   const {url,text,fromUrl,referenceItems,extractOnly,forceOcr}=JSON.parse(raw);
   if(evaluation && req.url==='/analyze' && extractOnly===true){
     if(typeof text!=='string'||!text.trim()||text.length>60000)return send(422,{error:'Invalid evaluation input'});
     return send(200,await analyze(null,text,true,emit,[],true));
   }
   if(evaluation && req.url==='/analyze' && Array.isArray(referenceItems)){
     if(!text?.trim()||text.length>60000||referenceItems.length>100)return send(422,{error:'Invalid evaluation input'});
     const items=referenceItems.map(({type,text})=>({type,text}));
     return send(200,await analyze(null,text,true,emit,items));
   }
   let source=null;
   if(url){
     try{source=publicUrl(url).href}
     catch{return send(422,{error:'공개 HTTP 또는 HTTPS 주소를 입력하세요. 본문만 분석하려면 URL을 비워 주세요.'})}
   }
   if(stream)res.writeHead(200,{'Content-Type':'application/x-ndjson; charset=utf-8','Cache-Control':'no-store'});
   if(req.url==='/preview'){
     if(!source)return send(422,{error:'공고 URL을 입력하세요.'});
     if(forceOcr!==true&&posterCache?.url===source&&posterCache.until>Date.now()){
       emit('html','같은 링크의 최근 OCR 결과 사용');
       emit('ocr','저장된 인식 본문 · '+posterCache.body.length+'자');
       return send(200,{body:posterCache.body});
     }
     emit('html','공개 HTML 확인 중');
     let initial,detailText=false;
     let body=await extract(source,page=>{initial=page}).catch(()=>'');
     const parsed=new URL(source);
     const rec=parsed.searchParams.get('rec_idx')?.replace(/\\$/,'')||parsed.pathname.match(/\/idx\/(\d+)/)?.[1];
     if(['www.saramin.co.kr','saramin.co.kr','m.saramin.co.kr'].includes(parsed.hostname)&&/^\d+$/.test(rec)){
       emit('html','사람인 공개 상세 본문 확인 중');
       let detailPage,detail='';
       for(let attempt=0;attempt<2&&!detailPage;attempt++){
         if(attempt)emit('html','상세 페이지 연결 재시도 중');
         try{detail=await extract('https://www.saramin.co.kr/api/jobs/job/content?rec_idx='+rec,page=>{detailPage=page})}
         catch(e){if(!['ECONNRESET','ETIMEDOUT','ABORT_ERR','EAI_AGAIN'].includes(e.code))break}
       }
       if(detail&&(!detailPage?.html.match(/<img\b/i)||/<table\b/i.test(detailPage.html)&&detail.includes('|')||detail.length>400)){
         const title=initial?.html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]||'';
         body=(title+'\n'+detail).trim();initial=detailPage;detailText=true;
         emit('html','사람인 상세 본문 '+detail.length+'자');
       }else if(detailPage&&/<img\b/i.test(detailPage.html)){
         const title=initial?.html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1];
         initial={...detailPage,heading:title,poster:true};
         emit('html','사람인 이미지형 상세 공고 확인');
       }
     }
     body=mergePreviewLines(body);
     emit('html','추출 본문 '+body.length+'자');
     if(!forceOcr&&!initial?.poster&&!detailText&&!localDutyStatus(body)&&(!body||initial?.html.includes('<iframe')||body.length<80)){
       emit('render','Chromium에서 텍스트 확인 중');
       try{body=mergePreviewLines(body,await rendered(source,emit,initial))}
       catch(e){emit('render',e.code==='ERR_MODULE_NOT_FOUND'?'선택 패키지 설치 필요':'자동 추출 중단')}
     }
     const canJudge=Boolean(process.env.UPSTAGE_API_KEY)&&!forceOcr&&!initial?.poster&&Boolean(body)&&!localDutyStatus(body);
     if(canJudge)emit('gate','추출된 담당 업무 확인 중');
     const decision=await previewDecision(body,{poster:initial?.poster,forceOcr:forceOcr===true,canJudge});
     if(canJudge)emit('gate',({sufficient:'담당 업무 확인',insufficient:'담당 업무 부족',uncertain:'판정 불확실'}[decision.status])
       +(decision.inputTokens==null?'':' · 입력 '+decision.inputTokens+' 토큰'));
     let ocrText='';
     if(decision.status==='insufficient'){
       emit('ocr','상세 공고 이미지 확인 중');
       try{ocrText=cleanOcrText(await rendered(source,emit,initial,{ocr:true}))}
       catch(e){emit('ocr',e.code==='ERR_MODULE_NOT_FOUND'?'선택 패키지 설치 필요':'이미지 인식 중단')}
       if(!ocrText)emit('ocr','추가로 인식된 본문 없음');
     }else emit('ocr','자동 인식 건너뜀');
     if(forceOcr===true&&typeof text==='string'&&text.trim())body=text.trim();
     else if(initial?.poster)body=initial.heading||'';
     body=mergePreviewLines(body,ocrText);
     if(!body)return send(422,{paste:true,error:'업무 내용을 자동으로 읽지 못했습니다. 원문에서 회사명과 주요 업무를 복사해 아래에 붙여넣어 주세요.'});
     if(initial?.poster&&ocrText&&forceOcr!==true)posterCache={url:source,body,until:Date.now()+600000};
     return send(200,{body,canReadImage:decision.status==='uncertain'||(decision.status==='insufficient'&&!ocrText&&forceOcr!==true)});
   }
   const body=text;
   if(!body||!body.trim()||body.length>60000)return send(422,{paste:true,error:'본문을 확인할 수 없습니다. 공고 제목과 주요 업무를 60,000자 이내로 붙여넣어 주세요.'});
   if(!process.env.UPSTAGE_API_KEY)return send(400,{error:'.env에 Upstage 키를 저장하고 서버를 재시작하세요.'});
   send(200,await analyze(source,body,!(source&&fromUrl),emit));
 }catch(e){if(evaluation&&e.evaluation)return send(502,e.evaluation);if(e instanceof SyntaxError)return send(502,{error:'Solar 응답을 JSON으로 읽지 못했습니다. 본문은 유지됩니다.'});send(502,{error:'분석 결과를 확인하지 못했습니다. '+(e.httpStatus?'Solar HTTP '+e.httpStatus:'공고 본문과 연결 상태를 확인해 주세요.')})}
 finally{busy=false}
}).listen(port,'127.0.0.1',()=>console.log(origin));
