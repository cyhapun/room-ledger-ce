import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { green, repo, reservation } from "./staging-policy.mjs";

function eligible(p) {
  return (
    p.state === "open" &&
    p.draft === false &&
    p.base.ref === "main" &&
    p.base.repo.full_name === repo &&
    p.user.login === "cyhapun" &&
    p.head.repo?.full_name === repo &&
    !["main", "staging"].includes(p.head.ref)
  );
}

// GitHub can briefly return the old label list after a successful write.
function confirmOwners(store, expected) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const actual = store.owners();
    if (actual.length === expected.length && actual[0] === expected[0]) return;
    if (attempt === 3) throw new Error("Reservation changed or not confirmed");
    store.pause();
  }
}

// The lock outlives a runner. Rebuild the waiting list even if GitHub coalesced events.
export function reconcile(store) {
  const [owner] = store.owners();
  if (owner && !eligible(store.pull(owner))) {
    store.release(owner);
    confirmOwners(store, []);
  }
  const [held] = store.owners();
  const base = store.ref("main");
  const pulls = store
    .open()
    .filter(eligible)
    .sort((a, b) => a.number - b.number);
  const ready = (p) =>
    green(p, store.ci(p.head.sha)) && store.current(base, p.head.sha);
  const next = held ? pulls.find((p) => p.number === held) : pulls.find(ready);
  if (!next || (held && !ready(next))) {
    if (held) return `Holding #${held} until current and green`;
    assert.equal(store.ref("main"), base, "Base changed");
    if (store.ref("staging") !== base) store.publish(base);
    assert.equal(store.ref("staging"), base, "Staging changed");
    store.probe(base);
    return "No eligible candidate. Serving main.";
  }
  const {
    number,
    head: { sha },
  } = next;
  if (!held) store.acquire(number);
  const fresh = store.pull(number);
  assert(
    eligible(fresh) &&
      fresh.head.sha === sha &&
      fresh.head.ref === next.head.ref &&
      ready(fresh),
    "Candidate changed",
  );
  confirmOwners(store, [number]);
  assert.equal(store.ref("main"), base, "Base changed");
  if (store.ref("staging") !== sha) store.publish(sha);
  assert.equal(store.ref("staging"), sha, "Staging changed");
  store.probe(sha);
  return `Staging reserved for #${number} at ${sha}. Waiting: ${
    pulls
      .filter((p) => p.number !== number)
      .map((p) => `#${p.number}`)
      .join(", ") || "none"
  }`;
}

const api = (path, ...args) =>
  execFileSync("gh", ["api", `repos/${repo}/${path}`, ...args], {
    encoding: "utf8",
    timeout: 25000,
    maxBuffer: 16 * 1024 * 1024,
  }).trim();
const read = (path) => JSON.parse(api(path));
const list = (path) => JSON.parse(api(path, "--paginate", "--slurp")).flat();
const github = {
  pause: () => execFileSync("sleep", ["2"]),
  owners() {
    const items = list(`issues?state=all&labels=${reservation}&per_page=100`);
    assert(
      items.length <= 1 && items.every((i) => i.pull_request),
      "Ambiguous Staging reservation",
    );
    return items.map((i) => i.number);
  },
  open: () => list("pulls?state=open&base=main&per_page=100"),
  pull: (n) => read(`pulls/${n}`),
  ref: (name) => read(`git/ref/heads/${name}`).object.sha,
  ci: (sha) =>
    read(
      `actions/workflows/ci.yml/runs?event=pull_request&head_sha=${sha}&per_page=1`,
    ).workflow_runs[0],
  current: (base, sha) => read(`compare/${base}...${sha}`).status === "ahead",
  acquire: (n) =>
    api(`issues/${n}/labels`, "-X", "POST", "-F", `labels[]=${reservation}`),
  release: (n) => api(`issues/${n}/labels/${reservation}`, "-X", "DELETE"),
  publish: (sha) =>
    api(
      "git/refs/heads/staging",
      "-X",
      "PATCH",
      "-f",
      `sha=${sha}`,
      "-F",
      "force=true",
    ),
  probe(sha) {
    appendFileSync(process.env.GITHUB_OUTPUT, `sha=${sha}\n`);
  },
};
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  assert.equal(process.env.GITHUB_REPOSITORY, repo);
  const summary = reconcile(github);
  console.log(summary);
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
}
