# Rental Management v2

A rewrite of `rental_management`, an app for running a rental house: rooms, tenants, contracts, meter readings, invoices and payments. The interface is in Vietnamese.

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

| Command               | Purpose                                  |
| --------------------- | ---------------------------------------- |
| `npm run check`       | Lint, type check, test and build         |
| `npm run db:generate` | Create a migration after a schema change |
| `npm run format`      | Format the code                          |

## Documentation

- [Contributing](CONTRIBUTING.md)
- [Project constitution](.specify/memory/constitution.md)
- [Tech stack](docs/TECH_STACK.md)
- [Moving the legacy data](docs/MIGRATION.md)

Never commit backups, encryption keys or tenant data.
