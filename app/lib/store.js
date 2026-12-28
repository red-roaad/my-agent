const fs = require("fs");
const path = require("path");
const { randomUUID } = require("crypto");

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "..", "data");
const FILE = path.join(DATA_DIR, "records.jsonl");

function ensureDir() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function readRecords() {
  ensureDir();
  if (!fs.existsSync(FILE)) return [];
  return fs
    .readFileSync(FILE, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      try {
        return JSON.parse(line);
      } catch (error) {
        return null;
      }
    })
    .filter(Boolean);
}

function appendRecord(record) {
  ensureDir();
  const records = readRecords();
  const same = records.filter(
    (item) => item.input_key === record.input_key && item.profile_version === record.profile_version
  );
  const version = same.length ? Math.max(...same.map((item) => Number(item.version) || 1)) + 1 : 1;
  const supersedes = same.length ? same[same.length - 1].record_id : null;
  const finalRecord = {
    ...record,
    record_id: randomUUID(),
    version,
    supersedes,
    created_at: record.created_at || new Date().toISOString()
  };
  fs.appendFileSync(FILE, `${JSON.stringify(finalRecord)}\n`);
  return finalRecord;
}

module.exports = { readRecords, appendRecord, FILE, DATA_DIR };