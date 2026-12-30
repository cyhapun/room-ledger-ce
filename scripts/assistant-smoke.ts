import { evaluateGemini } from "./assistant-gemini";

async function run() {
  if (process.env.ASSISTANT_SYNTHETIC_ONLY !== "1") throw Error("Disabled");
  const scores = await evaluateGemini(
    {
      model: process.env.GEMINI_MODEL ?? "",
      key: process.env.GEMINI_API_KEY ?? "",
    },
    fetch,
  );
  console.log(
    "Synthetic proposals matched",
    scores.filter(Boolean).length,
    "of",
    scores.length,
  );
  if (!scores.every(Boolean)) process.exitCode = 1;
}
run().catch(() => {
  console.error(
    "Gemini smoke test stopped. Check opt-in, model, credentials, quota or response format.",
  );
  process.exitCode = 1;
});
