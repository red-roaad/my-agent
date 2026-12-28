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
