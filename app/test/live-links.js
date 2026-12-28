const test = require("node:test");
const assert = require("node:assert/strict");
const { loadBoard, board } = require("../lib/boards");
const { analyzeJD } = require("../lib/jdAnalyzer");
const file = require("path").join(__dirname, "../../sample/input-1.txt");
const links = require("fs").readFileSync(file, "utf8").match(/https?:\/\/\S+/g);
assert.equal(links.length, 4);
for (const link of links) {
  const site = board(link);
  test(site, async t => {
    const page = await loadBoard(link);
    assert.ok(page.ok, page.error);
    const a = analyzeJD(page.jd, { inputType:"url", postingDetail:true });
    t.diagnostic(JSON.stringify({url:page.finalUrl, required:a.required.length,
      preferred:a.preferred.length, missing:a.missingSections, warnings:page.warnings}));
    assert.ok(a.required.length && a.workConditions.raw.length);
    if (site === "groupby" || site === "wanted") {
      assert.equal(a.status, "success");
    } else if (site === "saramin") {
      assert.ok(a.status === "success" || (a.status === "partial" && a.missingSections.includes("담당 업무")));
    } else {
      assert.equal(a.status, "partial");
      assert.ok(a.missingSections.includes("담당 업무"));
    }
    if (site === "search") assert.equal(board(page.finalUrl), "saramin");
  });
}

test("saramin multi-image OCR", async () => {
  const url = "https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=55660993&view_type=list";
  const page = await loadBoard(url);
  assert.ok(page.ok, page.error);
  const a = analyzeJD(page.jd, { inputType:"url", postingDetail:true });
  console.log(JSON.stringify({url:page.finalUrl, status:a.status, required:a.required.length,
    preferred:a.preferred.length, missing:a.missingSections, warnings:page.warnings}));
  assert.equal(a.status, "success");
  assert.ok(a.required.length >= 5);
  assert.ok(a.preferred.length >= 5);
  assert.deepEqual(a.missingSections, []);
});
