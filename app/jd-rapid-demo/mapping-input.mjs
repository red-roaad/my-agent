const dutyHeading=/^(?:담당\s*업무|주요\s*업무|직무\s*내용|업무\s*내용|합류하면\s*하게\s*될\s*업무를\s*소개해\s*드려요|responsibilities|duties)$/iu;
const otherHeading=/^(?:자격\s*(?:요건|사항)|지원\s*자격|필수\s*(?:요건|사항)|우대\s*(?:조건|요건|사항)|근무\s*조건|전형\s*절차|복리\s*후생|모집\s*(?:분야|부문)|포지션\s*개요|회사\s*소개|프로젝트\s*소개|합류하게\s*될\s*팀은\s*이런\s*업무를\s*하고\s*있어요|성장\s*기회)(?=\s|$|[:：]|[([])/u;
const bullet=/^[\sㆍ•▪*\-–—]+/u;
const headingText=text=>text.replace(bullet,'').replace(/^[\s[【\p{Extended_Pictographic}\uFE0F]+|[\s\]】:：]+$/gu,'');
const complaint=/(?:경험|경력|소지자|이수자|이해도|역량)\s*\.?$|(?:가능하신|보유하신|할 수 있는)\s*분/u;
const norm=text=>text.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');

function cellKinds(cells){
 const kinds=new Map();
 let section,table;
 for(const [key,value] of cells){
   const [line,column]=key.split('.').map(Number);
   if(column===1&&table&&line!==table.line+1&&!cells.has(line+'.'+table.column))table=undefined;
   const label=headingText(value);
   if(dutyHeading.test(label)){
     kinds.set(key,'heading');
     if(cells.has(line+'.'+(column+1))&&otherHeading.test(headingText(cells.get(line+'.'+(column+1))))){
       table={line,column};
     }else section='duty';
     continue;
   }
   if(otherHeading.test(label)){
     kinds.set(key,'other');
     if(column===1)section='other';
     if(cells.has(line+'.'+(column+1)))kinds.set(line+'.'+(column+1),'other');
     continue;
   }
   if(kinds.has(key))continue;
   if(table&&line>table.line&&cells.has(line+'.'+table.column)){
     kinds.set(key,column===table.column?'duty':'other');
   }else if(section)kinds.set(key,section);
 }
 return kinds;
}

export function nearOcrDuplicate(a,b){
 if(a.length<30||a.length!==b.length)return false;
 let differences=0;
 for(let i=0;i<a.length;i++){
   if(a[i]===b[i])continue;
   if(!/[가-힣]/u.test(a[i])||!/[가-힣]/u.test(b[i])||++differences>1)return false;
 }
 return differences===1;
}

function inlineDutyText(text){
 const heading=/(?:^|\s)(?:담당\s*업무|주요\s*업무|직무\s*내용|업무\s*내용)\s*(?=[:：ㆍ•▪])/u.exec(text);
 if(!heading)return null;
 return text.slice(heading.index+heading[0].length).replace(/^[:：]\s*/u,'')
   .split(/\s+(?:[📋🏠🎁🚀]\s*)?(?:자격\s*(?:요건|사항)|지원\s*자격|우대\s*(?:조건|요건|사항)|근무\s*조건)(?=\s|[:：]|$)/u,1)[0].trim();
}

export function mappingDuties(cells,sourceKeys,{singleRole=false,roleName=''}={}){
 const kinds=cellKinds(cells);
 const keys=new Set(sourceKeys);
 const inline=new Map();
 for(const [key,quote] of cells){
   if(!singleRole&&!keys.has(key))continue;
   const text=inlineDutyText(quote);
   if(text){inline.set(key,text);keys.add(key);}
 }
 if(singleRole)for(const [key,kind] of kinds)if(kind==='duty')keys.add(key);
 const records=[];
 for(const [key,quote] of cells){
   const inlineText=inline.get(key);
   if(!keys.has(key)||(!inlineText&&['other','heading'].includes(kinds.get(key))))continue;
   if(singleRole&&inline.size&&!inlineText&&kinds.get(key)!=='duty')continue;
   for(const part of (inlineText||quote).split(/(?<=\s)(?=[ㆍ•▪])/u)){
     const text=part.trim();
     const signature=norm(text.replace(/\[[^\]]+\]/gu,''));
     if(signature.length<8||signature===norm(roleName)||complaint.test(text))continue;
     const korean=(text.match(/[가-힣]/gu)||[]).length;
     if(korean>0&&korean/signature.length<0.35)continue;
     if(!korean&&!/\b[A-Za-z]{3,}\s+[A-Za-z]{3,}\s+[A-Za-z]{3,}\b/u.test(text))continue;
     const line=Number(key.split('.')[0]);
     const duplicate=records.findIndex(entry=>entry.signature===signature||(
       Math.abs(line-entry.line)<=2&&nearOcrDuplicate(entry.signature,signature)));
     if(duplicate===-1)records.push({key,text,signature,line});
     else if(records[duplicate].signature!==signature)records[duplicate]={key,text,signature,line};
   }
 }
 return records.map(({key,text})=>({key,quote:text}));
}

function grams(value){
 const words=value.normalize('NFC').toLowerCase().match(/[가-힣a-z0-9]{2,}/gu)||[];
 return new Set(words.flatMap(word=>[word,...Array.from({length:word.length-1},(_,i)=>word.slice(i,i+2))]));
}

export function unitShortlist(quote,units,limit=8){
 const query=grams(quote);
 const docs=units.map(unit=>({unit,name:grams(unit.name),goal:grams(unit.goal||'')}));
 const score=docs.map(({unit,name,goal})=>{
   let relevance=0;
   for(const term of query){
     if(!name.has(term)&&!goal.has(term))continue;
     relevance+=(name.has(term)?3:0)+(goal.has(term)?1:0);
   }
   return {id:unit.id,relevance};
 });
 return score.filter(unit=>unit.relevance>0).sort((a,b)=>b.relevance-a.relevance).slice(0,limit).map(unit=>unit.id);
}
