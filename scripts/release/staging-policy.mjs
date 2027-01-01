export const repo = "cyhapun/room-ledger-ce";
export const reservation = "staging-active";

export function green(pr, ci) {
  return (
    ci?.head_sha === pr.head.sha &&
    ci.head_branch === pr.head.ref &&
    ci.head_repository?.full_name === repo &&
    ci.event === "pull_request" &&
    ci.status === "completed" &&
    ci.conclusion === "success" &&
    ci.path === ".github/workflows/ci.yml" &&
    ci.actor?.login === "cyhapun"
  );
}
