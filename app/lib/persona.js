const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const FILE = path.join(__dirname, "..", "data", "persona-demo-001.json");

function loadPersona() {
  const raw = fs.readFileSync(FILE, "utf8");
  const persona = JSON.parse(raw);
  const hash = crypto.createHash("sha256").update(raw).digest("hex");
  return { ...persona, _hash: hash };
}

function personaPublic(persona) {
  const { _hash, ...rest } = persona;
  return {
    ...rest,
    profile_hash: _hash,
    mock: Boolean(persona.mock),
    status: persona.status || "unknown"
  };
}

module.exports = { loadPersona, personaPublic, FILE };