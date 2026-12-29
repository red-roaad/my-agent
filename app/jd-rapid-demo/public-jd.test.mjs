import assert from 'node:assert/strict';
import {allowed,publicUrl,parseJob} from './public-jd.mjs';
for(const url of ['file:///x','http://127.1','http://[::1]','http://localhost','https://user@example.com','https://example.com:8443','http://169.254.169.254','http://0x7f000001'])assert.throws(()=>publicUrl(url));
for(const ip of ['192.168.0.1','10.0.0.1','100.64.1.1','172.27.3.4','224.0.0.1'])assert.ok(!allowed(ip));
const description='고객 데이터를 분석하고 서비스 개선을 담당합니다. '.repeat(4);
assert.ok(parseJob('<script type="application/ld+json">'+JSON.stringify({'@type':'JobPosting',description})+'</script>').includes(description.trim()));
assert.ok(parseJob('<title>기획</title><h2>주요 업무</h2>'+description).includes('기획'));
assert.equal(parseJob('<title>표시 제한</title>주요 업무'+description),'');
assert.equal(parseJob('<script>주요 업무'+description+'</script>'),'');
console.log('URL and extraction checks passed');

const {enough}=await import('./render-jd.mjs');
assert.equal(enough('모집 부문 직무내용\nㆍ신규 기능 및 서비스 고도화 기획\nㆍ프로젝트 일정과 리소스 관리 및 개발팀과 소통\nㆍ기업 고객 요구사항 분석과 화면 기획\nㆍ개발 산출물과 품질 검수 총괄\n자격요건 및 우대사항'),true);
assert.equal(enough('제목만 표시'),false);

const {judgeDuties,localDutyStatus,mergePreviewLines,previewDecision}=await import('./preview-duty.mjs');
const table='모집부문 | 주요업무 | 자격요건 및 우대사항\n상품기획 경력직 | 시장·고객·경쟁 분석을 통한 상품기획 및 상품성 검토 | 경력 7년';
assert.equal(localDutyStatus(table),true);
assert.equal(localDutyStatus(table+'\n서비스기획 경력직 |  | 경력 3년'),false);
assert.equal(localDutyStatus('회사 소개\n신규 상품을 개발하고 판매 전략을 수립합니다.'),false);
const unexpected=()=>assert.fail('판정 호출이 필요 없는 경로');
assert.equal((await previewDecision(table,{canJudge:true},unexpected)).status,'sufficient');
assert.equal((await previewDecision('이미지형 공고',{poster:true,canJudge:true},unexpected)).status,'insufficient');
assert.equal((await previewDecision('회사 소개',{canJudge:true},async()=>({status:'insufficient'}))).status,'insufficient');
assert.equal((await previewDecision('회사 소개',{canJudge:true},async()=>({status:'uncertain'}))).status,'uncertain');
assert.equal((await judgeDuties('서비스 개편 업무',async()=>({status:'sufficient',evidence:[99]}))).status,'uncertain');
assert.equal((await judgeDuties('서비스 개편 업무',async(_stage,_prompt,{lines},ctx)=>{
 assert.equal(ctx.maxTokens,250);
 assert.deepEqual(lines,[{line:1,text:'서비스 개편 업무'}]);
 return {status:'sufficient',evidence:[1]};
})).status,'sufficient');
assert.equal(mergePreviewLines('업무   내용\n원문','업무 내용\n추가 인식'), '업무   내용\n원문\n추가 인식');
const {cleanOcrText}=await import('./preview-duty.mjs');
assert.equal(cleanOcrText([
 '담당업무',
 '-클로벌 시장 및 소비자 트렌드 분석을 통한 상품 전략 및 연간 신제품 로드맵 수립',
 'ㅡ 시제포이 BME 서브 HIS! 5% Ol lI +13) XH2E 718)',
 '-글로벌 시장 및 소비자 트렌드 분석을 통한 상품 전략 및 연간 신제품 로드맵 수립',
 '으',
 'OEM·ODM',
 '경력 5년 이상',
 '경력  5년 이상'
].join('\n')),[
 '담당업무',
 '-글로벌 시장 및 소비자 트렌드 분석을 통한 상품 전략 및 연간 신제품 로드맵 수립',
 'OEM·ODM',
 '경력 5년 이상'
].join('\n'));
