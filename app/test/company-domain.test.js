const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { analyzeJD } = require("../lib/jdAnalyzer");
const { extractCompanyDomain } = require("../lib/companyDomain");

const samplePath = path.join(__dirname, "../samples/jd-demo.md");
const sampleText = fs.readFileSync(samplePath, "utf8");
const sampleAnalysis = analyzeJD(sampleText, { source: "sample", inputType: "text" });
const sampleDomain = extractCompanyDomain({ analysis: sampleAnalysis, jdText: sampleText });

test("STEP1 결과로 STEP2 필수 5개 필드를 채운다", () => {
  assert.equal(sampleAnalysis.status, "success");
  for (const key of ["business", "product", "technology", "customers", "trends"]) {
    assert.ok(sampleDomain[key].trim().length > 0, key);
  }
  assert.match(sampleDomain.business, /AI|공공|소프트웨어|R&D/);
  assert.match(sampleDomain.product, /기획|PoC|R&D|서비스/);
  assert.match(sampleDomain.technology, /PM|요구사항|데이터|협업툴/);
  assert.match(sampleDomain.customers, /공공|기업|고객/);
  assert.ok(sampleDomain.unknowns.length > 0);
  assert.ok(sampleDomain.sources.length > 0);
});

test("근거가 없으면 미확인으로 채우고 미확인 목록에 남긴다", () => {
  const analysis = analyzeJD("아무 내용 없음", { source: "test", inputType: "text" });
  const domain = extractCompanyDomain({ analysis, jdText: "아무 내용 없음" });
  for (const key of ["business", "product", "technology", "customers", "trends"]) {
    assert.equal(domain[key], "미확인");
  }
  assert.ok(domain.unknowns.length >= 5);
  assert.ok(domain.sources.length > 0);
});