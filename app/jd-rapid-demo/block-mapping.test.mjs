import assert from 'node:assert/strict';
import {validateBlocks} from './block-mapping.mjs';
const tasks=[{task:'관리',quote:'범위·이슈·리스크·품질 관리'}];
const lists=[[{id:'a',name:'같은 이름'},{id:'b',name:'같은 이름'}]];
const row=(id,evidence)=>({blockId:1,candidateId:id,evidence,fit:'직접',reason:'근거'});
const [b]=validateBlocks(tasks,lists,[row(1,'범위 관리'),row(2,'리스크 관리'),row(2,'품질 관리'),row(3,'범위'),row(1,'계약 관리')]);
assert.deepEqual(b.mappings.map(x=>x.id),['a','b']);
assert.equal(b.issues.length,3);
assert.ok(b.mappings.every(m=>tasks[0].quote.includes(m.evidence)));
assert.equal(validateBlocks(tasks,lists,[])[0].status,'검토 필요');
assert.equal(validateBlocks(tasks,lists,[{...row(0,'품질'),fit:'미배정'}])[0].status,'미배정');
console.log('block validation passed');
const keyed=[new Map([['2001070704_25v1',{name:'생성형 AI 모델 학습',id:'2001070704_25v1'}]])];
const prediction={blockId:1,id:'2001070704_25v1',unit:'생성형 AI 모델 학습',fit:'직접',reason:'검사',evidence:'품질 관리'};
const check=patch=>validateBlocks(tasks,keyed,[{...prediction,...patch}])[0];
assert.equal(check({}).mappings.length,1);
assert.equal(check({unit:'다른 이름'}).mappings.length,0);
assert.equal(check({id:'2001070704_25v2'}).mappings.length,0);
assert.equal(check({id:'',unit:'',fit:'미배정'}).status,'미배정');
const {resolveRows}=await import('./web-analysis.mjs');
const officialRows=resolveRows({rows:[['1',prediction.unit,prediction.id,'품질 관리','직접','검증']]},
 [{...tasks[0],blockId:1,codes:['20010707']}],{'20010707':{units:[[prediction.unit,prediction.id]]}},[]);
assert.equal(officialRows[0].mappings[0].id,prediction.id);
const {normalizeSourceKey}=await import('./web-analysis.mjs');
assert.equal(normalizeSourceKey(' [7.1] '),'7.1');
const numberedTasks=[
 {...tasks[0],blockId:1,codes:['20010707']},
 {...tasks[0],blockId:2,quote:'생성형 AI 학습',codes:['20010707']}
];
const groups={'20010707':{units:[[prediction.unit,prediction.id]]}};
const officialMapping=[prediction.unit,prediction.id,'생성형 AI 학습','직접','검증'];
assert.equal(resolveRows({byBlock:{B2:[officialMapping]}},numberedTasks,groups,[])[1].mappings.length,1);
assert.equal(resolveRows({rows:[['2,',...officialMapping]]},numberedTasks,groups,[])[1].mappings.length,1);
assert.equal(resolveRows({byBlock:{B1:[officialMapping]}},numberedTasks,groups,[])[0].mappings.length,0);
const {mappingResponseFormat,resolveUnitCodes}=await import('./web-analysis.mjs');
const codeTasks=numberedTasks.map(t=>({...t,roleId:1}));
const schema=mappingResponseFormat(codeTasks,groups).json_schema.schema;
assert.deepEqual(schema.properties.byBlock.required,['B1','B2']);
assert.deepEqual(schema.$defs.role1.items.enum,[prediction.id]);
const resolved=resolveUnitCodes({byBlock:{B1:[prediction.id,'20010707'],B2:[]}},codeTasks,groups,[]);
assert.equal(resolved[0].mappings[0].unit,prediction.unit);
assert.equal(resolved[0].issues.length,1);
assert.equal(resolved[1].status,'미배정');
assert.equal(resolveUnitCodes({byBlock:{}},codeTasks,groups,[])[1].issues.length,1);

const {sourceRows}=await import('./web-analysis.mjs');
const {mappingDuties,unitShortlist}=await import('./mapping-input.mjs');
const ocr=[
 '담당업무',
 '-클로벌 시장 및 소비자 트렌드 분석을 통한 상품 전략 및 연간 신제품 로드맵 수립',
 'ㅡ 시제포이 BME 서브 HIS! 5% Ol lI +13) XH2E 718)',
 '-글로벌 시장 및 소비자 트렌드 분석을 통한 상품 전략 및 연간 신제품 로드맵 수립',
 '- 협력사와 함께 제품 개발, 생산 및 품질 관리',
 '자격요건 및 우대사항',
 '- 관련 경력 5년 이상'
].join('\n');
const ocrCells=sourceRows(ocr).cells;
assert.deepEqual(mappingDuties(ocrCells,[...ocrCells.keys()]).map(d=>d.key),['4.1','5.1']);
const table=sourceRows('모집부문 | 주요업무 | 자격요건\n상품기획 | 시장·고객 분석 및 상품 판매전략 수립 | 상품기획 경험').cells;
assert.deepEqual(mappingDuties(table,[...table.keys()]).map(d=>d.key),['2.2']);
assert.deepEqual(unitShortlist('상품 판매전략 수립',[
 {id:'unrelated',name:'위생 검사'},{id:'related',name:'상품 판매전략 수립'}
]),['related']);
const restricted={...codeTasks[0],unitIds:[]};
assert.equal(mappingResponseFormat([restricted],groups).json_schema.schema.$defs.block1.properties.ids.maxItems,0);
assert.equal(resolveUnitCodes({byBlock:{B1:[prediction.id]}},[restricted],groups,[])[0].mappings.length,0);
const inlinePosting=sourceRows([
 '[코스닥기업] AX 프로젝트 담당자',
 '모집분야 프로젝트지원 📋 주요업무 ㆍAI 솔루션 PoC 기획 및 수행 ㆍAI 솔루션 신규 기능 테스트(QA) 및 이슈 대응 ㆍAI 프로젝트 지원 📋 자격요건 • 경력 3년 이상'
].join('\n'));
assert.deepEqual(mappingDuties(inlinePosting.cells,['1.1'],{singleRole:true}).map(d=>[d.key,d.quote]),[
 ['2.1','ㆍAI 솔루션 PoC 기획 및 수행'],
 ['2.1','ㆍAI 솔루션 신규 기능 테스트(QA) 및 이슈 대응'],
 ['2.1','ㆍAI 프로젝트 지원']
]);
const {groundedSkills}=await import('./web-analysis.mjs');
const skillsSource=sourceRows('자격요건 · 생성형 AI 관련 지식 보유자\n우대사항 · Text to SQL 업무 경험').cells;
assert.deepEqual(groundedSkills([
 {name:'생성형 AI 지식',source:'[1.1]',evidence:'생성형 AI 관련 지식 보유자'},
 {name:'생성형 AI 지식',source:'1.1',evidence:'생성형 AI 관련 지식 보유자'},
 {name:'SQL 인증',source:'2.1',evidence:'SQL 인증 자격증'}
],skillsSource),[{name:'생성형 AI 지식',sourceId:'1.1',evidence:'생성형 AI 관련 지식 보유자'}]);
const sameLine=sourceRows('📋 자격요건 • 생성형 AI 관련 지식 보유자 📋 우대사항 ㆍText to SQL 업무 경험').cells;
const requiredClaim={name:'생성형 AI 지식',source:'1.1',evidence:'생성형 AI 관련 지식 보유자'};
const preferredClaim={name:'Text to SQL',source:'1.1',evidence:'Text to SQL 업무 경험'};
assert.deepEqual(groundedSkills([requiredClaim,preferredClaim],sameLine,'required').map(s=>s.name),['생성형 AI 지식']);
assert.deepEqual(groundedSkills([requiredClaim,preferredClaim],sameLine,'preferred').map(s=>s.name),['Text to SQL']);
const offset=sourceRows('공고 제목\n📋 자격요건 • 생성형 AI 관련 지식 보유자 📋 우대사항 ㆍText to SQL 업무 경험').cells;
assert.equal(groundedSkills([requiredClaim],offset,'required')[0].sourceId,'2.1');
const ambiguous=sourceRows('공고 제목\n자격요건: 생성형 AI 관련 지식 보유자\n우대사항: 생성형 AI 관련 지식 보유자').cells;
assert.deepEqual(groundedSkills([requiredClaim],ambiguous,'required'),[]);

const reasonTask={...codeTasks[0],unitIds:[prediction.id]};
const {mappings:reasonMappings,unmatched:reason}=resolveUnitCodes({byBlock:{B1:{
 ids:[],unmatchedReason:'원문에는 품질 검사만 있으며 모델 학습은 언급되지 않습니다.'
}}},[reasonTask],groups,[])[0];
assert.deepEqual(reasonMappings,[]);
assert.equal(reason,'원문에는 품질 검사만 있으며 모델 학습은 언급되지 않습니다.');
assert.deepEqual(mappingResponseFormat([reasonTask],groups).json_schema.schema.$defs.block1.required,['ids','unmatchedReason']);
assert.match(resolveUnitCodes({byBlock:{B1:{ids:[],unmatchedReason:''}}},[restricted],groups,[])[0].unmatched,/후보 검색/);
const {titleClassFallback}=await import('./web-analysis.mjs');
assert.ok(titleClassFallback('게임 컨텐츠 기획자').includes('08030205'));
const gamePosting=sourceRows([
 '주요업무','프로젝트 소개','회사가 제작하는 2D 액션 게임에 대한 소개입니다.',
 '[합류하게 될 팀은 이런 업무를 하고 있어요]','던전과 몬스터를 기획하는 팀입니다.',
 '[합류하면 하게 될 업무를 소개해 드려요]','던전 시스템과 몬스터 콘텐츠를 기획합니다.',
 '자격요건','게임 콘텐츠 기획 경험을 보유하신 분'
].join('\n'));
assert.deepEqual(mappingDuties(gamePosting.cells,['1.1.7'],{singleRole:true}).map(d=>d.key),['7.1']);
