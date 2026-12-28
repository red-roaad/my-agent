// Keep the posting sections separate from the company card and FIT examples.
function groupbyJD(url, text) {
  if (!/^https?:\/\/(www\.)?groupby\.kr\/positions\/\d+(?:[/?#]|$)/i.test(url)) return "";
  const sections = new Map();
  let current;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const key = line.replace(/\s/g, "");
    if (["주요업무", "자격요건", "우대사항", "근무지"].includes(key)) {
      current = key;
      sections.set(key, []);
    } else if (current && /^(지원하기|이채용공고,|내구직조건만족도)/.test(key)) {
      break;
    } else if (/^(채용절차|합류하면|복지및혜택|전형절차)/.test(key)) {
      current = null;
    } else if (current) {
      sections.get(current).push(line);
    }
  }
  if (!sections.get("주요업무")?.length && !sections.get("자격요건")?.length) return "";
  const result = [];
  for (const [key, lines] of sections) {
    if (!lines.length) continue;
    if (key === "근무지") result.push("## 근무 조건", "근무지: " + lines[0]);
    else result.push("## " + key, ...lines);
  }
  if (sections.get("자격요건")?.some(line => /학력\s*무관/.test(line))) result.push("## 학력", "학력 무관");
  return result.join("\n");
}
module.exports = { groupbyJD };
