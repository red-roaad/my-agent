const fs = require("fs");
const path = require("path");
const { randomUUID } = require("crypto");

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "..", "data");
const FILE = path.join(DATA_DIR, "extraction-records.jsonl");

function appendExtractionRecord(analysis, extra = {}) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const record = {
    schema_version: 1,
    record_type: "jd_extraction",
    event: "success",
    extraction_id: randomUUID(),
    created_at: analysis.processedAt || new Date().toISOString(),
    input_key: analysis.inputKey,
    content_key: analysis.contentKey,
    input_type: analysis.inputType,
    source: analysis.source,
    url: extra.url || null,
    job_id: extra.job_id || null,
    status: analysis.status,
    counts: {
      required: analysis.required.length,
      preferred: analysis.preferred.length,
      education: analysis.education.length
    },
    missing_sections: analysis.missingSections,
    summary: analysis.summary,
    fetch: analysis.fetch || null
  };
  fs.appendFileSync(FILE, `${JSON.stringify(record)}\n`);
  return record;
}

module.exports = { appendExtractionRecord, FILE };