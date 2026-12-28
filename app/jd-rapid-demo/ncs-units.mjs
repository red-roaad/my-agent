import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const dir=new URL('./reference/ncs/',import.meta.url);
const manifest=JSON.parse(await readFile(new URL('manifest.json',dir)));
const units=[], df=new Map();
function grams(text){
  const t=text.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  return new Set([...Array.from(t.slice(1),(_,i)=>t.slice(i,i+2)).filter(g=>/^[가-힣]{2}$/.test(g)), ...(text.toLowerCase().match(/[a-z]{2,}/g)??[])]);
}
for(const [file,hash] of Object.entries(manifest.checksum)){
  if(!/^\d\d\.json$/.test(file))continue;
  const raw=await readFile(new URL(file,dir));
  if(createHash('sha256').update(raw).digest('hex')!==hash)throw Error('NCS checksum '+file);
  const classes=[JSON.parse(raw)].flatMap(Object.values).flatMap(Object.values).flatMap(Object.values).flatMap(Object.values);
  for(const c of classes)for(const u of c.units){
    const terms=grams(u.name);
    units.push({name:u.name,id:u.classification_number,occupation:c.name_20260427,terms});
    for(const t of terms)df.set(t,(df.get(t)||0)+1);
  }
}
if(units.length!==manifest.coverage.units)throw Error('NCS unit count');
export function candidates(text){
  // Only the first bullet list in the synthetic benchmark, before qualifications.
  const block=text.split(/\n\s*\n/).find(b=>/^\s*(?:[-•]|\d+\))\s+/m.test(b));
  const lines=block?.split('\n').filter(l=>/^\s*(?:[-•]|\d+\))\s+/.test(l))??[];
  if(!lines.length)throw Error('업무 목록 없음');
  return rankLines(lines);
}
export function rankLines(lines){
  const matches=lines.map(line=>{
    const query=grams(line);
    const ranked=units.map(({terms,...unit})=>{
      let score=0;
      for(const t of terms)if(query.has(t))score+=Math.log(units.length/df.get(t));
      return {...unit,score:score*(/^(01|02|20)/.test(unit.id)?2:1)/Math.sqrt(terms.size||1)};
    }).filter(u=>u.score>0).sort((a,b)=>b.score-a.score);
    const seen=new Set(),top=[];
    for(const u of ranked)if(!seen.has(u.name)){
      seen.add(u.name);top.push(u);
      if(top.length===4)break;
    }
    return {line,top};
  });
  return {version:manifest.dataset_version,matches,names:[...new Set(matches.flatMap(m=>m.top.map(u=>u.name)))]};
}

// Web only. Keep the original benchmark ranking unchanged.
let goalIndex;
async function indexGoals(){
  const {gunzipSync}=await import('node:zlib');
  const goals=JSON.parse(gunzipSync(await readFile(new URL('goals.json.gz',dir))));
  const freq=new Map();
  const entries=units.map(u=>{
    const goal=goals[u.id]||'';
    const words=grams(goal);
    for(const g of words)freq.set(g,(freq.get(g)||0)+1);
    return {u,goal,words,role:grams(u.occupation)};
  });
  return {entries,freq};
}
export async function webCandidates(tasks,roles=[]){
  const {entries,freq}=await (goalIndex??=indexGoals());
  const context=roles.join(' ');
  const digital=/IT\s*프로젝트|정보시스템|프로덕트|서비스\s*기획|UX|소프트웨어|웹\s*기획|앱\s*기획/i.test(context);
  const roleQuery=grams(context);
  // Search expansions affect ranking only. No official codes or assignments are inferred.
  const synonyms=[
    [/WBS|일정|마일스톤/i,'프로젝트 일정관리 작업분류체계'],
    [/리스크|위험/,'프로젝트 위험관리'],
    [/인력|리소스|인원/,'프로젝트 인적자원관리 자원 투입계획'],
    [/조율|소통|협업|조직.*연결|커뮤니케이션/,'프로젝트 의사소통관리 이해관계자'],
    [/산정|견적|예산/,'프로젝트 원가관리 비용'],
    [/명세서/,'SW제품 명세 작성 요구사항 분석'],
    [/인터뷰|고객.*피드백|고객.*문제/,'사용자 리서치 이용행태 조사 고객 니즈'],
    [/가설|사용자 테스트|사용성/,'UX 요구 분석 아이디어 시각화 평가 사용성'],
    [/화면|사용자 흐름|와이어/,'UI 아키텍처 태스크 플로우 정보 구조 와이어프레임'],
    [/기능 요구|운영 정책|예외 상황|기능 명세/,'SW 사양 명세 운영 시나리오 요건 정의'],
    [/출시 범위|완료 기준|릴리스/,'개발 목표 계획 프로젝트 범위 관리'],
    [/지표|전환율|사용률|성과 측정/,'성과지표 성과 측정 관리 모니터링'],
  ];
  function overlap(q,terms,counts){
    let sum=0;
    for(const g of q)if(terms.has(g))sum+=counts?Math.log(1+units.length/(counts.get(g)||1)):1;
    return sum/Math.sqrt(terms.size||1);
  }
  return tasks.map(t=>{
    const main=grams(t.task+' '+t.quote),expanded=grams(t.search.join(' '));
    const q=t.quote+' '+t.task;
    const related=grams(digital?synonyms.filter(([pattern])=>pattern.test(q)).map(x=>x[1]).join(' '):'');
    const ranked=entries.map(({u,goal,words,role})=>{
      const boost=1+Math.min(1.8,overlap(roleQuery,role)*0.9);
      const domain=digital?(/^(SW제품|UI\/UX|IT프로젝트|응용SW|정보기술기획)/.test(u.occupation)?3.5:/인공지능|착용형|가상현실|블록체인|스마트기기|핀테크|디지털트윈/.test(u.occupation)&&!context.includes(u.occupation)?0.25:1):1;
      const score=domain*boost*(2*overlap(related,u.terms,df)+2*overlap(related,words,freq))+domain*boost*(overlap(main,u.terms,df)+overlap(expanded,u.terms,df)
        +1.7*overlap(main,words,freq)+overlap(expanded,words,freq));
      return {id:u.id,name:u.name,occupation:u.occupation,goal,score};
    }).filter(u=>u.score>0).sort((a,b)=>b.score-a.score);
    return ranked.slice(0,10);
  });
}

export const datasetVersion=manifest.dataset_version;
export async function blockCandidates(tasks,roles){
  const probes=tasks.flatMap((t,i)=>[...new Set(t.search)].slice(0,8).map(term=>({task:term,quote:term,search:[],i})));
  const ranked=await webCandidates([...tasks,...probes],roles);
  return tasks.map((t,i)=>{
    const pool=new Map();
    const add=u=>pool.set(u.id,u);
    ranked[i].slice(0,6).forEach(add);
    for(const [j,p] of probes.entries())if(p.i===i)ranked[tasks.length+j].slice(0,2).forEach(add);
    ranked[i].forEach(add);
    return [...pool.values()].slice(0,22);
  });
}

// Full classification catalogue for web analysis. No lexical ranking or top-K.
export async function fullCatalog(){
  const {gunzipSync}=await import('node:zlib');
  const goals=JSON.parse(gunzipSync(await readFile(new URL('goals.json.gz',dir))));
  const catalog=new Map();
  for(const file of Object.keys(manifest.checksum).filter(x=>/^\d\d\.json$/.test(x))){
    const tree=JSON.parse(await readFile(new URL(file,dir),'utf8'));
    for(const group of [tree].flatMap(Object.values).flatMap(Object.values).flatMap(Object.values)){
      for(const [code,c] of Object.entries(group)){
        const name=c.name_20260427;
        catalog.set(code,{name,definition:c.occupation_definition,units:c.units.map(u=>({id:u.classification_number,name:u.name,occupation:name,goal:goals[u.classification_number]||''}))});
      }
    }
  }
  return catalog;
}
