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
| Browser tests      | Playwright                             | 1.66.1          | Added when there are flows to cover                  |
| Chatbot            | `@anthropic-ai/sdk`, `claude-opus-5-6` | 1.25.0          | Added with `010-assistant-query`                     |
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
