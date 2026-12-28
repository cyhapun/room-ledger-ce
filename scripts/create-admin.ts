import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { z } from "zod";
import { getDatabase } from "@/db/client";
import { createAccount } from "@/domain/accounts/service";

/** Reads lines without echoing them, so the password never shows on screen. */
async function readHiddenLines(prompts: string[]): Promise<string[]> {
  const lines = createInterface({
    input: process.stdin,
    output: new Writable({ write: (_chunk, _encoding, done) => done() }),
    terminal: process.stdin.isTTY,
  })[Symbol.asyncIterator]();
  const answers: string[] = [];
  for (const prompt of prompts) {
    process.stderr.write(prompt);
    const { value, done } = await lines.next();
    process.stderr.write("\n");
    if (done) {
      throw new Error("No password was entered");
    }
    answers.push(value);
  }
  return answers;
}

async function main() {
  const username = process.argv[2];
  if (!username) {
    throw new Error("Usage: npm run create-admin -- <username>");
  }
  const [password, repeated] = await readHiddenLines([
    "Password (at least 10 characters): ",
    "Repeat the password: ",
  ]);
  if (password !== repeated) {
    throw new Error("The passwords do not match");
  }
  await createAccount(
    getDatabase(),
    { id: null, source: "cli" },
    { username, password, role: "admin" },
  );
  console.log(`Administrator "${username}" created.`);
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(
      error instanceof z.ZodError ? z.prettifyError(error) : error.message,
    );
    process.exit(1);
  },
);
