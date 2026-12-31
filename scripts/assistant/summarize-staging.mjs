import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import cases, { hybridCases, longChats } from "./evaluation-cases.mjs";

const plans = new Map(
  [...cases, ...hybridCases, ...longChats].map((item) => [item.id, item]),
);
const modes = [false, true, "v1.5", "v2"];
assert.equal(
  process.argv.length,
  3,
  "Supply one results file from one revision",
);
const records = new Map();
for (const line of readFileSync(process.argv[2], "utf8")
  .split("\n")
  .filter(Boolean)) {
  const record = JSON.parse(line);
  records.set(record.key, record);
}
const byCase = new Map();
for (const record of records.values()) {
  const id = Number(record.key.split("-")[0]);
  const plan = plans.get(id);
  if (!plan || !modes.includes(record.mode)) continue;
  const expected = plan.steps?.length ?? (plan.follow ? 2 : 1);
  const progress = {
    ...record,
    id,
    expected,
    correct: record.turns.filter((turn) => turn.correct === true).length,
    graded: record.turns.filter((turn) => typeof turn.correct === "boolean")
      .length,
    available: record.turns.filter((turn) => !turn.unavailable).length,
  };
  const paired = byCase.get(id) ?? new Map();
  paired.set(record.mode, progress);
  byCase.set(id, paired);
}
const paired = [...byCase.values()].filter(
  (item) => item.size === modes.length,
);
const sum = (items, key) => items.reduce((acc, item) => acc + item[key], 0);
const summaries = modes.map((mode) => {
  const cases = paired.map((item) => item.get(mode));
  const long = cases.filter((item) => item.expected >= 4);
  return {
    mode,
    pairedCases: cases.length,
    longCases: long.length,
    allTurnsCorrect: cases.filter((item) => item.correct === item.expected)
      .length,
    correctTurns: sum(cases, "correct"),
    gradedTurns: sum(cases, "graded"),
    availableTurns: sum(cases, "available"),
    expectedTurns: sum(cases, "expected"),
  };
});
console.log(
  JSON.stringify({ recordedCases: byCase.size, modes: summaries }, null, 2),
);
