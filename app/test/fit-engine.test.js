const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { analyzeJD } = require("../lib/jdAnalyzer");
const { evaluateMatch } = require("../lib/matcher");
const { loadPersona } = require("../lib/persona");

const ROOT = path.join(__dirname, "..");
const sampleText = fs.readFileSync(path.join(ROOT, "samples", "jd-demo.md"), "utf8");
const sampleCompany = JSON.parse(fs.readFileSync(path.join(ROOT, "samples", "company-demo.json"), "utf8"));
const persona = loadPersona();

function evaluate(analysis) {
  return evaluateMatch({
    id: "unit-test",
    analysis,
    companyDomain: sampleCompany,
    persona_hash: persona._hash
  });
}

test("샘플 JD는 13개 요구사항/15개 원자로 매핑되고 점수와 범위가 재현된다", () => {
  const analysis = analyzeJD(sampleText, { source: "sample", inputType: "text" });
  const result = evaluate(analysis);

  assert.equal(result.gate, "conditional_pass");
  assert.equal(result.score, 70.96);
  assert.equal(result.scoreBand, "partial_fit");
  assert.equal(result.requirements.length, 13);
  assert.equal(result.aspects.length, 15);
  assert.equal(result.policyVersion, "1.0.0");
  assert.equal(result.mappingVersion, "1.0.0");
  assert.equal(result.coverage, 100);
  assert.ok(result.scoreMin <= result.score && result.score <= result.scoreMax);
  assert.ok(Math.abs(result.categories.reduce((sum, category) => sum + category.weight, 0) - 100) < 0.2);
  assert.equal(result.record.policy_version, "1.0.0");
  assert.equal(result.record.mapping_version, "1.0.0");
  assert.ok(result.aspects.every((aspect) => aspect.weight > 0));
});

test("필수 매핑이 없으면 점수를 만들지 않고 보류로 남긴다", () => {
  const analysis = {
    inputKey: "unit-unknown-required",
    required: [{ id: "R1", text: "양자컴퓨팅 연구", section: "work" }],
    preferred: [],
    workConditions: {},
    summary: []
  };
  const result = evaluate(analysis);

  assert.equal(result.gate, "confirm_required");
  assert.equal(result.score, null);
  assert.equal(result.scoreBand, "hold_pending");
  assert.equal(result.scoreMin, 0);
  assert.ok(result.scoreMax > 0);
  assert.ok(result.unknowns.some((item) => item.startsWith("R1 양자컴퓨팅 연구")));
  assert.equal(result.record.status, "needs_review");
});

test("우대 미매핑은 필수 게이트를 막지 않고 커버리지와 범위로 표시한다", () => {
  const analysis = analyzeJD(sampleText, { source: "sample", inputType: "text" });
  analysis.preferred = [...analysis.preferred, { id: "P5", text: "양자컴퓨팅 프로젝트 경험", section: "preferred" }];
  const result = evaluate(analysis);

  assert.equal(result.gate, "conditional_pass");
  assert.notEqual(result.score, null);
  assert.ok(result.coverage < 100);
  assert.ok(result.scoreMin < result.score);
  assert.ok(result.score < result.scoreMax);
  assert.ok(result.unknowns.some((item) => item.startsWith("P5 양자컴퓨팅 프로젝트 경험")));
  assert.equal(result.record.score, result.score);
});