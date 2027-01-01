# Contributing

These rules apply to people and AI agents alike.

## Contribution terms

You retain copyright in your own work. By intentionally submitting a contribution for inclusion, you offer your original contribution under the [Room Ledger Source Available License 1.0](LICENSE), unless a separate written agreement applies. Only submit work you have authority to license on these terms. This does not assign ownership or automatically authorize separate commercial relicensing of your work.

- Preserve the [copyright notice](NOTICE), [name and logo policy](TRADEMARKS.md) and applicable third-party notices. Label unofficial forks and summarize your changes.
- Identify reused material, its source, license and modifications in your pull request. Include required license texts and update [third-party notices](THIRD_PARTY_NOTICES.md) when dependencies or assets change.
- Use fictional examples. Never include credentials, real rental records, conversation exports or private deployment details in commits, screenshots or issue reports.

## Language

- Code, commits, pull requests and documentation are in English.
- Text shown to users of the app is in Vietnamese.

## Branches

- Never commit directly to `main`. Every feature or fix gets its own branch, created from the latest `main`.
- Name branches `<type>/<short-description>`, lowercase and hyphenated.
- Features with a Spec Kit specification include its number: `feat/001-auth`.
- Keep merged branches, both on GitHub and locally. Do not delete them.

| Type       | Use for                                  | Example                        |
| ---------- | ---------------------------------------- | ------------------------------ |
| `feat`     | New features                             | `feat/001-auth`                |
| `fix`      | Bug fixes                                | `fix/duplicate-invoice`        |
| `refactor` | Restructuring without behavior changes   | `refactor/billing-service`     |
| `docs`     | Documentation only                       | `docs/contribution-guidelines` |
| `test`     | Tests only                               | `test/settlement-cases`        |
| `chore`    | Configuration, tooling, CI, dependencies | `chore/upgrade-next`           |

## Commits

Follow [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/):

```
<type>(<scope>): <description>

<body: why the change is needed>
```

- `type` comes from the table above, plus `perf`, `build`, `ci`, `style` and `revert`.
- `scope` is the module and is optional: `auth`, `rooms`, `tenants`, `contracts`, `meters`, `billing`, `payments`, `assistant`, `db`, `migration`.
- Write the description in the imperative mood, lowercase, with no trailing period. Keep the first line within 72 characters.
- Mark incompatible changes with `!` after the type and a `BREAKING CHANGE:` footer.

Each commit holds **one meaningful change**, small enough to review and revert on its own. Schema, business logic, UI, documentation and dependency upgrades go in separate commits. Tests go with the code they cover.

```
feat(db): add invoices table with unique period constraint
feat(billing): calculate electricity cost from tariff
fix(payments): prevent lost update on concurrent payments
```

## Pull requests

- Every change reaches `main` through a pull request covering one feature or fix.
- The title follows the commit format. The description says what changed, why, and how it was tested.
- Run `npm run check` before opening a pull request.
- Merge with a merge commit so the small commits are kept. Do not squash.

An AI agent may merge its own pull request when all of these hold:

1. CI passes on the latest commit.
2. The agent has reviewed the full diff and fixed what it found.
3. The change does not touch production data, publish anything, or spend money.

Never bypass a failed gate with a web merge or direct push.

Anything else waits for the project owner.

## Publication checks

Install the checks in this clone with
`git config --local core.hooksPath scripts/publication/hooks`.
Python 3.10 or newer is required. Run
`python3 -B -m unittest discover -s scripts/publication` for the scanner tests.
The scanner reports rule names. Review the entire diff and commit messages
before publishing, including any binary files and free-form content.
