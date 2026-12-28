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
assert.equal(mappingResponseFormat([restricted],groups).json_schema.schema.$defs.block1.maxItems,0);
assert.equal(resolveUnitCodes({byBlock:{B1:[prediction.id]}},[restricted],groups,[])[0].mappings.length,0);
