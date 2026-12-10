# Contributing

Thanks for helping improve E-com. Please open an issue first for large changes so maintainers can agree on scope.

## Local setup

Follow the [Quick Start](./README.md#quick-start). Before opening a pull request, run:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

The database-backed app requires PostgreSQL. `npm test` runs the existing Node.js tests and does not require the database.

## Branches and commits

Branch from `main` and use a descriptive prefix:

- `feat/<short-description>` for a feature
- `fix/<short-description>` for a bug fix
- `docs/<short-description>` for documentation
- `test/<short-description>` for tests or test infrastructure

Keep pull requests focused and use clear commit messages. Do not include `.env` files, API keys, payment credentials, customer data, or production database dumps.

## Pull requests

- Explain the problem and the approach; link related issues.
- Add or update tests for behavior changes.
- Update documentation and environment examples when configuration changes.
- Include screenshots or a short recording for storefront/admin UI changes when possible.
- Confirm that lint, typecheck, tests, and the production build pass locally.
- Keep secrets and real customer information out of code, screenshots, logs, and test fixtures.

CI runs the same checks for pull requests. The [pull request template](./.github/PULL_REQUEST_TEMPLATE.md) has a submission checklist.
