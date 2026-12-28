# Anonymous Talk

Anonymous Talk is a planned private inbox for anonymous feedback. The current
App Router scaffold displays a static page. It has no authentication, database,
email delivery or feedback endpoints.

## Current status

The foundation is provisionally accepted. Phase 2 adds lazy server configuration,
public application metadata, OTP policy constants and an API response type.
The cache-only npm environment blocked dependency installation. Lint passed,
strict type checking is blocked by missing Vitest imports, and unit tests are
pending. Full production build validation is required before release.

- [Architecture and module flow](docs/architecture.md)
- [Environment configuration](docs/environment.md)
- [Validation results and blockers](docs/validation-status.md)

## Development

Read [AGENTS.md](./AGENTS.md) before working in this directory. Use npm at
the project root. Dependency installation and validation require separate
approval. The scripts below require the project dependencies to be installed.

| Script | Purpose |
| --- | --- |
| npm run lint | Check source files with ESLint |
| npm run typecheck | Generate Next.js route types, then check strict TypeScript without emitting JavaScript |
| npm run build | Generate a production build in .next |
| npm run dev | Start the local development server with approval |
| npm start | Serve a completed production build with approval |

## Structure

- `src/app` contains the root layout, global styles and home page. Empty route
  directories reserve space for future work.
- `@/*` maps to `src/*`. Use relative imports for adjacent files.
- `tests/unit` contains synthetic configuration tests and a server-only boundary
  test. The Vitest configuration disables project environment-file loading.
- `docs` records design decisions, environment requirements and validation status.

The static page needs no credentials. Keep secrets out of version control.
Future server integrations include NextAuth.js, MongoDB Atlas, Resend and
React Email. Review privacy and abuse controls before enabling submissions.
