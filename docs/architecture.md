# Application architecture

Anonymous Talk currently serves a static App Router page. The configuration
modules support future backend features. No request handler connects to a
database, authenticates a user or sends a message.

## How configuration flows

1. UI and server code can read the public name from `src/config/app.ts`.
   This file has no imports and contains no credentials.
2. A server operation imports just the getter it needs from
   `src/config/env.ts`. Importing the module defines schemas and functions.
   It does not validate credentials or initialize clients.
3. Calling a getter reads the applicable keys, validates them with Zod and
   returns the requested value or a small configuration object. A failed check
   throws an error containing fixed text and key names. Keep even that error on
   the server. Never pass credentials through props, response objects or logs.
4. A future service can use `src/constants/auth.ts` to read the OTP policy.
   The durations use seconds. No OTP is generated or stored in this phase.
5. Route handlers can use the type-only `ApiResponse<T>` from `src/types/api.ts`.
   Narrow on `success` before reading `data` or the failure `code`. This type
   does not validate untrusted input or choose HTTP status codes.

## Directory responsibilities

| Location | Responsibility |
| --- | --- |
| `src/app` | App Router pages, layouts and future HTTP handlers |
| `src/components`, `src/hooks` | UI and interactive client behavior |
| `src/config`, `src/constants`, `src/types` | Configuration, policy values and shared contracts |
| `src/schemas`, `src/services` | Request validation and business rules |
| `src/lib`, `src/models` | Infrastructure clients and persistence |
| `src/emails` | HTML and plain-text templates for registration and resend OTPs, welcome emails, password recovery, password changes and feedback notifications |
| `src/lib/brevo.ts` | Server-only delivery through Brevo's transactional email HTTP API using native fetch, a 10-second timeout and no automatic retries |
| `src/utils` | Independent reusable helpers |
| `tests` | Unit, integration and end-to-end checks |

Keep server imports direct. Do not re-export environment readers from a shared
client entry point. Use the existing `@/*` alias for cross-directory app imports.
Prefer relative imports for nearby files. Build backend operations before their UI.

See [environment configuration](environment.md) and [validation status](validation-status.md).
