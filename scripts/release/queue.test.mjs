import { expect, it } from "vitest";
import { reconcile } from "./queue.mjs";
import { repo } from "./staging-policy.mjs";

function fixture() {
  const source = { full_name: repo };
  const pr = (number) => ({
    number,
    state: "open",
    draft: false,
    user: { login: "cyhapun" },
    base: { ref: "main", repo: source },
    head: { repo: source, ref: `feat/${number}`, sha: `sha${number}` },
  });
  const first = pr(1),
    second = pr(2);
  const pulls = [second, first];
  const refs = { main: "initial", staging: "previous" };
  const blocked = new Set();
  const stale = new Set();
  const writes = [];
  let owner;
  const store = {
    owners: () => (owner ? [owner] : []),
    open: () => pulls,
    pull: (n) => pulls.find((p) => p.number === n),
    ref: (n) => refs[n],
    current: (_, sha) => !stale.has(sha),
    ci: (sha) => ({
      head_sha: sha,
      head_branch: pulls.find((p) => p.head.sha === sha)?.head.ref,
      head_repository: source,
      event: "pull_request",
      status: "completed",
      conclusion: blocked.has(sha) ? "failure" : "success",
      path: ".github/workflows/ci.yml",
      actor: { login: "cyhapun" },
    }),
    acquire: (n) => {
      owner = n;
    },
    release: (n) => {
      expect(n).toBe(owner);
      owner = undefined;
    },
    publish: (sha) => {
      writes.push(sha);
      refs.staging = sha;
    },
    probe: (sha) => expect(sha).toBe(refs.staging),
  };
  return {
    store,
    first,
    second,
    blocked,
    stale,
    writes,
    refs,
    run: () => reconcile(store),
  };
}

it("reserves the oldest ready PR and ignores duplicate events", () => {
  const { run, writes, store } = fixture();
  expect(run()).toContain("Waiting: #2");
  run();
  expect(store.owners()).toEqual([1]);
  expect(writes).toEqual(["sha1"]);
});
it("does not preempt a later PR already under test", () => {
  const { run, writes, blocked } = fixture();
  blocked.add("sha1");
  run();
  blocked.clear();
  run();
  expect(writes).toEqual(["sha2"]);
});
it("keeps the slot during edits and publishes only the tested replacement", () => {
  const { run, writes, first, blocked } = fixture();
  run();
  first.head.sha = "fix";
  blocked.add("fix");
  run();
  expect(writes).toEqual(["sha1"]);
  blocked.clear();
  run();
  expect(writes).toEqual(["sha1", "fix"]);
});
it.each([{ draft: true }, { state: "closed" }])(
  "hands off on release %o",
  (change) => {
    const { run, writes, first } = fixture();
    run();
    Object.assign(first, change);
    run();
    expect(writes).toEqual(["sha1", "sha2"]);
  },
);
it("requires a fresh base and green update after merge", () => {
  const { run, writes, first, second, stale, refs, store } = fixture();
  run();
  first.state = "closed";
  refs.main = "merged";
  stale.add("sha2");
  run();
  expect(store.owners()).toEqual([]);
  second.head.sha = "updated";
  run();
  expect(writes).toEqual(["sha1", "merged", "updated"]);
});
it("never stages a fork even when CI succeeds", () => {
  const { run, writes, first } = fixture();
  first.head.repo = { full_name: "other/fork" };
  run();
  expect(writes).toEqual(["sha2"]);
});
it("serves main until a candidate passes CI", () => {
  const { run, writes, store } = fixture();
  store.ci = () => undefined;
  run();
  expect(writes).toEqual(["initial"]);
});
it("stops when the base changes while reserving", () => {
  const { run, writes, store, refs } = fixture();
  store.acquire = () => {
    refs.main = "changed";
    store.owners = () => [1];
  };
  expect(run).toThrow("Base changed");
  expect(writes).toEqual([]);
});
it("stops if a new tip arrives during selection", () => {
  const { run, first, store, writes } = fixture();
  store.acquire = () => {
    first.head.sha = "changed";
  };
  expect(run).toThrow("Candidate changed");
  expect(writes).toEqual([]);
});

it("waits for stale label reads on handoff and fails closed on persistent mismatch", () => {
  const { run, first, store, writes } = fixture();
  run();
  first.state = "closed";
  let pending = 0;
  const owners = store.owners;
  const release = store.release;
  store.release = (n) => {
    release(n);
    pending = 2;
  };
  store.pause = () => {
    pending--;
  };
  store.owners = () => (pending > 0 ? [1] : owners());
  run();
  expect(writes).toEqual(["sha1", "sha2"]);
  const other = fixture();
  other.store.acquire = () => {};
  other.store.pause = () => {};
  expect(other.run).toThrow("Reservation changed");
  expect(other.writes).toEqual([]);
});
