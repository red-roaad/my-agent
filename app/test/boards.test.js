const test = require("node:test");
const assert = require("node:assert/strict");
const {loadBoard} = require("../lib/boards");
const {analyzeJD} = require("../lib/jdAnalyzer");
const noJS = async () => ({ok:false,error:"offline"});
const page = (finalUrl,text) => ({ok:true,finalUrl,text,warnings:[]});

test("사람인 검색에서 제목 일치, 중복 제거, 빈 공고 건너뛰기", async () => {
  const searchHtml = ["개발","PM","PM","서비스 PM"].map((title,i) =>
    '<a href="/?rec_idx=' + [1,2,2,3][i] + '">' + title + '</a>').join("");
  const calls = [];
  const result = await loadBoard("https://www.saramin.co.kr/zf_user/search?searchword=pm", async u => {
    if (u.includes("searchword")) return {ok:true,searchHtml};
    calls.push(u.split("=")[1]);
    return page(u, u.endsWith("3") ? "경력\n3년 이상\n근무형태\n정규직\n우대사항\n개발 경험\n급여\n협의" : "로그인");
  }, noJS, async () => ({ ok: false, error: "ocr disabled" }));
  assert.deepEqual(calls, ["2","3"]);
  assert.equal(result.analysisStatus, "partial");
  assert.ok(analyzeJD(result.jd, { postingDetail: true }).missingSections.includes("담당 업무"));
  assert.doesNotMatch(result.jd, /협의/);
});
test("원티드의 접힌 본문 뒤 근무지 보존 및 렌더링 결과 선택", async () => {
  const url = "https://www.wanted.co.kr/wd/403984";
  const text = "주요업무\n제품 기획\n자격요건\n7년 이상\n상세 정보 더 보기\n태그\n간식\n근무지역\n서울";
  const r = await loadBoard(url, async u=>page(u,text),async u=>page(u,text.replace("상세 정보 더 보기","우대사항\n분석 경험")));
  assert.equal(r.analysisStatus,"success");
  assert.match(r.jd,/분석 경험/);
  assert.match(r.jd,/근무지: 서울/);
  assert.doesNotMatch(r.jd,/간식/);
});
test("잡코리아 우대 미기재와 빈 페이지 구분", async () => {
  const url = "https://www.jobkorea.co.kr/Recruit/GI_Read/50543111";
  const r = await loadBoard(url,async u=>page(u,"총 1 개의 포지션\nPM 신입·경력1년↑정규직\n접수기간"),noJS);
  assert.equal(r.analysisStatus,"partial");
  assert.deepEqual(analyzeJD(r.jd,{postingDetail:true}).missingSections,["우대 사항","담당 업무"]);
  assert.equal(analyzeJD(r.jd).status,"partial");
  assert.equal((await loadBoard(url,async u=>page(u,"로그인"),noJS)).ok,false);
});
