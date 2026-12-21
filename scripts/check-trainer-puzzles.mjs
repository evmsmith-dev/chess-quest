// Applies the "would a person see it?" rules (src/lib/puzzle-sense.js) to a puzzle file and keeps
// the puzzles that pass. Usage: node scripts/check-trainer-puzzles.mjs <in.json> <out.json>
import { readFileSync, writeFileSync } from "node:fs";
import { senseProblems, withoutNearCopies, relabelPlainCaptures, relabelPromotions, capSameLine, DROPPED_BY_EYE } from "../src/lib/puzzle-sense.js";

const [inFile, outFile] = process.argv.slice(2);
const all = JSON.parse(readFileSync(inFile, "utf8"));
const relabelled = relabelPlainCaptures(all) + relabelPromotions(all);
const kept = [];
const reasons = {};
for (const p of all) {
  const problems = DROPPED_BY_EYE[p.fen] ? ["dropped by eye"] : senseProblems(p);
  if (!problems.length) { kept.push(p); continue; }
  const key = problems[0].match(/^(only|not free|spite check|desperado|quiet first move|underpromotion|dropped by eye|recapture|pawn race|engine-only)/)?.[0] || problems[0];
  reasons[key] = (reasons[key] || 0) + 1;
}
const unique = capSameLine(withoutNearCopies(kept));
writeFileSync(outFile, JSON.stringify(unique));
console.log(`${unique.length} of ${all.length} kept (${kept.length - unique.length} near-copies or repeated lines, ${relabelled} relabelled)`, reasons);
