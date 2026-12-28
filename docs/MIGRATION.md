# Moving the Legacy Data

The import reads a backup. It never connects to the legacy database.

## 1. Back up

```bash
mongodump --uri "<MONGO_URI>" --db "<MONGO_DB>" --out migration/data/dump
```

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
npm run import-legacy -- migration/data/dump/<MONGO_DB>
```

Nothing is saved. Read `migration/data/import-report.md`:

- **Unexplained differences** must be none. Otherwise the import refuses to save, and the import needs a fix.
- **Records to review** are mistakes already in the legacy data. They are imported as they were and flagged.

## 4. Save

Add `--commit`. Everything is saved, or nothing is.

Remove `LEGACY_DATA_ENCRYPTION_KEY` from `.env.local` afterwards.

## 5. Switch over

1. Use both apps for one billing cycle.
2. Import a new backup into a new empty database.
3. Keep MongoDB read-only for 90 days.

Accounts keep their passwords, except one that still has the default password of the legacy app. Create an administrator with `npm run create-admin` if none can sign in.
