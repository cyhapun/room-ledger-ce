# Tech Stack

Decided on 2026-12-28. These versions were installed together and built successfully with TypeScript 7 and Node 26.

| Layer              | Choice                                 | Version         | Status                                               |
| ------------------ | -------------------------------------- | --------------- | ---------------------------------------------------- |
| Runtime            | Node.js LTS                            | 26.x            | Installed                                            |
| Language           | TypeScript, strict mode                | 7.1.2           | Installed                                            |
| Web                | Next.js App Router, React              | 16.5.3, 19.3.1  | Installed                                            |
| Styling            | Tailwind CSS                           | 4.3.5           | Installed                                            |
| Lint and format    | Biome                                  | 2.6.12          | Installed                                            |
| Unit tests         | Vitest                                 | 5.1.2           | Installed                                            |
| CI                 | GitHub Actions                         |                 | Installed                                            |
| Workflow           | Spec Kit                               | 1.5.1           | Installed                                            |
| Components         | shadcn/ui                              | 4.24.1          | Installed                                            |
| Validation         | Zod                                    | 4.6.7           | Installed                                            |
| Database           | PostgreSQL on Neon, Singapore          |                 | PGlite for development and tests; Neon at deployment |
| ORM and migrations | Drizzle ORM, drizzle-kit               | 0.45.4, 0.31.11 | Installed                                            |
| Authentication     | Better Auth                            | 1.7.32          | Installed                                            |
| Browser tests      | Playwright Core                        | 1.66.1          | Installed, uses local Google Chrome                  |
| Assistant lab      | Local workflow, Gemini REST evaluation | v1beta          | Opt-in CLI, synthetic fixtures only                  |
| Legacy backup      | `mongodb` driver                       | 7.10.1          | Installed, until the data has moved                  |
| Hosting            | Vercel, Singapore                      |                 | Added at deployment                                  |

A library is installed only when a feature uses it. The legacy app declared several it never imported.

## Notes

- **npm** is the only package manager. Do not add another lockfile.
- **Next.js** must stay at 16.5.2 or later for the December 2026 security fixes.
- **Drizzle** stays on the stable 0.45 line until 1.0 is released.
- **drizzle-kit** pulls in an old esbuild that `npm audit` reports as moderate. It is a development tool and is not part of the deployed app.
- **mongodb** stays on version 7, because Better Auth does not accept version 8 as a peer.
- **Vercel Hobby** is limited to non-commercial use. Budget for Pro, $20 per month, before using the app to collect rent.

## Rejected

| Option             | Reason                                                                             |
| ------------------ | ---------------------------------------------------------------------------------- |
| Rust               | Its strength is performance; this app is mostly forms and billing rules            |
| Ruby on Rails      | A good fit for this kind of app, but adds a language next to JavaScript            |
| FastAPI with React | Two applications and two sets of types to maintain                                 |
| MongoDB            | The data is relational and needs foreign keys, unique constraints and transactions |

## Account and deployment safeguards

Use Better Auth with fixed 24-hour sessions and optional TOTP. Save recovery
codes offline before enrollment. Password changes invalidate pending challenges.
Use at least 15 characters for new account passwords. Keep provider MFA separate.
The security page can end all other sessions. Treat the auth secret as a
recovery dependency for enrolled accounts.

A per-response nonce protects dynamic scripts. Search terms travel in POST
bodies and use session-bound encrypted URLs for up to 30 minutes. Keep body
logging off. Sharp decodes and normalizes new contract images before encryption.
Existing files are unchanged.

Apply migrations with a dedicated provisioning connection. Create an empty
non-owner login without memberships, then apply scripts/cloud/demo-runtime.sql
only on the demo. Verify TLS, no CREATE privilege on public, no legacy document
access, insert-only audit and no DELETE on payments or invoices before switching
the application URL. Review grants explicitly for each new migration. Never
reuse demo credentials for live data. CODEOWNERS requests review where supported.
It does not enforce branch protection. Keep live secrets outside ordinary CI.
