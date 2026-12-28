const test = require("node:test");
const assert = require("node:assert/strict");
const { groupbyJD } = require("../lib/groupby");
const { analyzeJD } = require("../lib/jdAnalyzer");

test("그룹바이 상세 공고에서 전형 및 추천 영역 제외", () => {
  const text = "주요업무\n기획\n자격요건\n학력 무관\n우대사항\n판매 경험\n채용절차\n면접\n합류하면 얻을 수 있는 것\n근무지\n서울 송파구\n지원하기\n추천 공고";
  const result = analyzeJD(groupbyJD("https://groupby.kr/positions/14090", text));
  assert.equal(result.status, "success");
  assert.equal(result.required.length, 2);
  assert.deepEqual(result.preferred.map(item => item.text), ["판매 경험"]);
  assert.equal(result.workConditions.location, "서울 송파구");
  assert.equal(groupbyJD("https://groupby.kr/startups/2292", text), "");
});
