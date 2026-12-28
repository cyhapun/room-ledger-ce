# Moving the Legacy Data

The import reads a backup. It never connects to the legacy database.

## 1. Back up

Set these in `.env.local`, with the values the legacy app uses. Never paste them in a chat or a ticket: the address holds a password.

| Variable           | Value       |
| ------------------ | ----------- |
| `LEGACY_MONGO_URI` | `MONGO_URI` |
| `LEGACY_MONGO_DB`  | `MONGO_DB`  |

```bash
npm run backup-legacy
```

It only reads. Do not use the legacy app while it runs. The backup goes to a new folder in `migration/data/dump`, in the format of `mongodump`, whose backups work as well. Remove both variables afterwards.

Store the backup **together with the legacy `DATA_ENCRYPTION_KEY`**, outside this repository. Without the key, national IDs and phone numbers cannot be read. `migration/data/` is ignored by git.

## 2. Prepare an empty database

Set these in `.env.local`:

| Variable                     | Value                                                |
| ---------------------------- | ---------------------------------------------------- |
| `DATABASE_URL`               | An empty PostgreSQL database                         |
| `DATA_ENCRYPTION_KEY`        | A **new** key: `openssl rand -base64 32`. Back it up |
| `LEGACY_DATA_ENCRYPTION_KEY` | `DATA_ENCRYPTION_KEY` of the legacy app              |
| `LEGACY_WATER_FEE`           | `WATER_FEE` of the legacy app, if it was not 50000   |

Then run `npm run db:migrate`.

## 3. Try it

```bash
npm run import-legacy -- migration/data/dump/<folder>
```

Nothing is saved. Read `migration/data/import-report.md`:

- **Unexplained differences** must be none. Otherwise the import refuses to save, and the import needs a fix.
- **Unexpected data** lists fields the legacy app never wrote and badly formatted values. They are kept in the encrypted copies, but the new app does not show them.
- **Records to review** are mistakes already in the legacy data. They are imported as they were and flagged.

## 4. Save

Add `--commit`. Everything is saved, or nothing is.

Check the prices of electricity and water in the app. The import works them out from old readings and invoices.

Then list the records to review, and check them off. Until then they carry the label "Cần kiểm tra", and such an invoice is left out of settlements.

```bash
npm run check-legacy              # list them
npm run check-legacy -- <id>...   # check some off
npm run check-legacy -- --all     # check all off
```

Remove `LEGACY_DATA_ENCRYPTION_KEY` from `.env.local` afterwards.

## 5. Switch over

1. Use both apps for one billing cycle.
2. Import a new backup into a new empty database. It holds only what is in the legacy app. Renewals, people added to a room, contract photos and anything else entered in the new app before this step have to be entered again.
3. Keep MongoDB read-only for 90 days.

Accounts keep their passwords, except one that still has the default password of the legacy app. Create an administrator with `npm run create-admin` if none can sign in.
