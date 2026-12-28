// Accept a shared predicate only inside a contiguous list of single-word items.
function sourceSpan(quote,value){
  if(typeof value!=='string'||value.trim().length<2)return null;
  if(quote.includes(value))return value;
  const parts=value.trim().split(/\s+/);
  if(parts.length!==2||parts[0].length<2)return null;
  for(const m of quote.matchAll(/(?:^|\s)([가-힣A-Za-z0-9]+(?:[·ㆍ,] *[가-힣A-Za-z0-9]+)+) ([가-힣]+)(?=$|[\s.,])/gu)){
    if(m[2]===parts[1]&&m[1].split(/[·ㆍ,] */).includes(parts[0]))return m[0].trim();
  }
  return null;
}

export function validateBlocks(tasks,lists,answers){
  if(!Array.isArray(answers))throw Error('Invalid mapping response');
  return tasks.map(({task,quote},i)=>{
    const blockId=i+1;
    const responses=answers.filter(a=>a?.blockId===blockId);
    const mappings=[],issues=[],seen=new Set();
    const unmatched=[];
    if(!responses.length)issues.push('블록 응답 누락');
    else for(const m of responses){
      const official=lists[i] instanceof Map;
      const u=official?lists[i].get(m.id):Number.isInteger(m?.candidateId)?lists[i][m.candidateId-1]:null;
      const empty=official?m.id===''&&m.unit==='':m.candidateId===0;
      if(official&&u&&u.name!==m.unit){
        issues.push('능력단위명과 분류번호 불일치 · '+m.id);continue;
      }
      const evidence=sourceSpan(quote,m.evidence);
      if(!evidence){
        issues.push('원문 근거 불일치 · '+(u?.name||'미배정'));continue
      }
      if(empty&&m.fit==='미배정'&&typeof m.reason==='string'&&m.reason.trim()){
        unmatched.push(evidence+' — '+m.reason);continue;
      }
      if(!u){issues.push(official?'후보 외 분류번호 · '+m.id:'후보 번호 오류');continue}
      if(seen.has(u.id)){issues.push('능력단위 중복');continue}
      if(!['직접','부분'].includes(m.fit)||typeof m.reason!=='string'||!m.reason.trim()){
        issues.push('대응 유형 또는 사유 누락');continue
      }
      seen.add(u.id);
      mappings.push({id:u.id,unit:u.name,classification:u.id.slice(0,8),occupation:u.occupation,
        evidence,activity:m.evidence,fit:m.fit,reason:m.reason});
    }
    return {blockId,task,quote,mappings,issues,
      status:issues.length?'검토 필요':mappings.length?'배정':'미배정',
      unmatched:unmatched.join(' / ')};
  });
}
