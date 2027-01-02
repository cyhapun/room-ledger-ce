# Room Ledger — Community Edition

Room Ledger is a self-hosted rental management app with a **Vietnamese AI assistant**. Manage rooms, contracts, utility readings, invoices and payments from your phone or desktop. The interface is in Vietnamese. Built with Next.js, TypeScript and PostgreSQL.

[Demo sign-in](https://room-ledger-demo.vercel.app) · [Run locally](#run-locally) · [License](#license-and-permitted-use)

The hosted demo is by invitation. [Contact the author](https://github.com/cyhapun) for a trial account. Each sign-in opens a 30-minute session with synthetic data. The assistant can save confirmed changes in your private demo session.

## AI assistant

Ask in Vietnamese which rooms have unpaid invoices, look up a bill or draft a monthly invoice. If a meter reading is missing, the assistant can ask for it and show you the updated draft. **You review and confirm before a reading or invoice is saved.**

The assistant is optional and disabled by default. It requires a configured language model. On the hosted demo, invited testers can ask questions and save a reading or invoice in their own session. Messages and selected ledger data may be sent to the AI provider. Use synthetic data in the demo and use mentions and masking to protect personal information.

## Features

- **Rooms and tenants**: who lives where, who signed, and where each contract stands with its payments.
- **Contracts**: photos of the signed paper, reminders before they expire, renewals with their history, and settlement with the deposit.
- **Electricity and invoices**: one invoice for each room and month, corrections that keep the original, partial payments, and a picture with a transfer QR code to send or print.
- **Dashboard**: debts, income by month and by contract, electricity, due days and the longest stays.
- **Accounts**: administrator, manager and read-only roles, optional two-factor authentication and active session review. National IDs, phone numbers and contract photos are encrypted.

## License and permitted use

Room Ledger is **source available** under the [Room Ledger Source Available License 1.0](LICENSE). You may study the code, run it privately, modify it and contribute improvements. A rental operator can self-host it for properties they own or lease and rent out on their own account, even when collecting rent for profit.

Selling the software, running a service for other landlords, or charging others for deployment, customization or maintenance requires separate written permission. Paying a general-purpose hosting provider is allowed. Contact the [maintainer](https://github.com/cyhapun) about other uses.

Read the [copyright notice](NOTICE), [name and logo policy](TRADEMARKS.md), [third-party notices](THIRD_PARTY_NOTICES.md) and [contribution terms](CONTRIBUTING.md#contribution-terms). The license controls if this summary differs.

## Repository scope

This edition preserves the development history with private operational material removed. Commit IDs have changed. Some historical commits have no remaining file changes. Deployment settings and private infrastructure are excluded. Use synthetic data for local development.

### Configuration

Use fictional records and keep local settings out of Git. The example contract starts with no deposit and a twelve-month term. Set `DEFAULT_CONTRACT_DEPOSIT` (whole VND) and `DEFAULT_CONTRACT_TERM_MONTHS` (1–120) in the server environment to change suggestions on authorized screens. Individual contracts remain editable.

For imports, `LEDGER_FIRST_MANAGED_PERIOD` optionally sets the first month for gap warnings and restoration checks on imported contracts. Leave it empty to include all periods. Leave `DEMO_DATABASE_FINGERPRINT` unset for ordinary installations. Demo access requires a separate synthetic database and a matching host.

## Project History

Room Ledger follows an earlier rental application built with FastAPI and MongoDB.

Development moved to Room Ledger in December 2026. The new application uses Next.js, TypeScript and PostgreSQL. The [migration guide](docs/MIGRATION.md) describes how to import records from a legacy backup and reconcile the results.

## Run locally

Install Git and Node.js 26 with npm. The local setup uses PGlite, an embedded PostgreSQL database. Use synthetic records while testing.

```bash
git clone https://github.com/cyhapun/room-ledger-ce.git
cd room-ledger-ce
npm ci
cp .env.example .env.local
```

Set `BETTER_AUTH_SECRET` and `DATA_ENCRYPTION_KEY` in `.env.local`. Generate a separate value for each with `openssl rand -base64 32`. Keep the encryption key backed up separately from the database. Never commit these values.

Start the local database in one terminal and leave it running.

```bash
npm run db:dev
```

In a second terminal, open the same project directory and run the following commands. Choose a password when prompted.

```bash
npm run db:migrate
npm run create-admin -- localadmin
npm run dev
```

Open [Room Ledger on localhost](http://localhost:3000) and sign in as `localadmin`. For a hosted installation, supply your own PostgreSQL database, authentication origin, secrets and backup process. The demo credentials and deployment infrastructure are excluded from this edition.

## Development commands

| Command                | Purpose                                  |
| ---------------------- | ---------------------------------------- |
| `npm run check`        | Lint, type check, test and build         |
| `npm run test:browser` | Test the latest build in local Chrome    |
| `npm run db:generate`  | Create a migration after a schema change |
| `npm run db:migrate`   | Apply the migrations to `DATABASE_URL`   |
| `npm run format`       | Format the code                          |

For browser checks, install Google Chrome and run `npm run check` followed by `npm run test:browser`. Rebuild after app changes. The test starts its own loopback servers with in-memory PGlite, generated credentials and synthetic records. It runs the same scenarios with a touch viewport at 375 pixels and a desktop viewport at 1280 pixels. No local account or development database is required.

The bank account for the QR code is optional: see the `BANK_*` lines in `.env.example`.

## Code

| Folder       | Content                                                                   |
| ------------ | ------------------------------------------------------------------------- |
| `src/app`    | Pages and server actions. They check permissions, then call the domain    |
| `src/domain` | Business rules, one folder per module. Money only in `src/domain/billing` |
| `src/db`     | Schema and migrations                                                     |
| `src/lib`    | Encryption, sign-in, dates and formatting                                 |
| `scripts`    | Administrator account, legacy data and browser checks                     |
| `specs`      | One specification per feature                                             |

## Documentation

- [Release history](CHANGELOG.md)
- [Contributing](CONTRIBUTING.md)
- [Project constitution](.specify/memory/constitution.md)
- [Tech stack](docs/TECH_STACK.md)
- [Moving the legacy data](docs/MIGRATION.md)

Never commit backups, encryption keys or tenant data.
