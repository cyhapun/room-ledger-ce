# Room Ledger

A web app for running a rental house, on phones and computers. The interface is in Vietnamese.

- **Rooms and tenants**: who lives where, who signed, and where each contract stands with its payments.
- **Contracts**: photos of the signed paper, reminders before they expire, renewals with their history, and settlement with the deposit.
- **Electricity and invoices**: one invoice for each room and month, corrections that keep the original, partial payments, and a picture with a transfer QR code to send or print.
- **Dashboard**: debts, income by month and by room, electricity, due days and the longest stays.
- **Accounts**: administrators, managers and read-only users. National IDs, phone numbers and contract photos are encrypted.

The app is not deployed yet. An AI chatbot that prepares drafts for the owner to confirm is planned and not built.

## Local launcher on macOS

With Node.js 26 and the project dependencies installed, double-click `Khoi-dong-Room-Ledger.command` in Finder. Keep it in the repository root. Opening it again reopens the running app at `http://127.0.0.1:3000`. Keep Terminal open and press Control+C there to stop. If another service uses port 3000, stop that service before retrying.

- **Installed local copy.** When `.data/local-copy/` or the marker `.data/use-local-copy` exists, sign in with the copied accounts. Changes stay in this independent snapshot. The launcher stops if the database, keys or sign-in accounts are missing. It never creates a new administrator in this mode.
- **Fresh preview.** Without either path, the launcher uses `.data/preview/` for synthetic records. The first time, enter a password for `admin` twice in Terminal (10–128 characters). Input stays hidden.

Each mode keeps its own `postgres/` directory and private `keys.json`. Keep them together. The launcher applies migrations only to the selected local database and connects over a private Unix socket. Neither mode connects to the original installation or synchronizes with the legacy app. Never commit the data or keys.

## Development

Requires Node.js 26. The local database is PostgreSQL embedded in Node, so nothing else needs to be installed.

```bash
npm install
cp .env.example .env.local   # then set the two secrets
npm run db:dev               # keep running in its own terminal
npm run db:migrate
npm run create-admin -- <username>
npm run dev
```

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

- [Contributing](CONTRIBUTING.md)
- [Project constitution](.specify/memory/constitution.md)
- [Tech stack](docs/TECH_STACK.md)
- [Moving the legacy data](docs/MIGRATION.md)

Never commit backups, encryption keys or tenant data.
