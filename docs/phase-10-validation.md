# Phase 10 backend validation

## Offline results

The local review covered 13 App Router route files and their supporting modules. The commands below used installed dependencies. The suite uses synthetic configuration, in-memory Mongoose documents and mocked external operations. No live deployment, server, provider or database was used.

| Command | Final exit | Result |
| --- | --- | --- |
| `node node_modules/vitest/vitest.mjs run --config vitest.config.mts` | 0 | 159 passed in 13 files |
| `npm run lint` | 0 | No reported diagnostics |
| `node node_modules/typescript/bin/tsc --noEmit --incremental false` | 1 | Nine diagnostics in NextAuth v4 declarations |

NextAuth 4.24.15 imports missing types for `@auth/core/adapters`, `cookie`, and seven Nodemailer paths. No application or test diagnostics remained. Keep strict checking and library checks enabled. Review a compatible supported declaration or package solution under separate dependency approval. The application uses Credentials and Resend. The project excludes Nodemailer and its type package. Do not introduce substitute declarations to silence diagnostics.

The first suite run had one failure. The feedback mock used a string instead of an ObjectId-compatible message ID. Correcting that fixture allowed the scheduling-failure path to execute. The project session type now extends the NextAuth default user shape. Registration cookie expiry retains the original cookie attributes. Post-commit verification, welcome and password-change scheduling failures now produce sanitized warnings and preserve the committed result.

## Registration, email and exception review

The second follow-up added 32 cases. All 16 exported HTTP operations across 13 route files returned sanitized 500 responses for unexpected mocked service rejections. Recognized database connection failures return 503 with retry guidance. Verification failures share one 422 response for missing accounts and invalid challenges. Unusable reset links share one 422 response for expiration, invalidation and replay.

Registration normalizes the identifiers before lookup, rejects verified email and username collisions, and reuses an eligible pending record. Successful, duplicate and simulated unique-index race requests return the same 202 response. The model declares separate unique indexes for email and username. Actual Atlas index presence and concurrent write enforcement remain unverified.

All five delivery functions were exercised with mocked provider rejection, returned errors and successful acceptance. Template errors are handled inside the same asynchronous delivery boundary. The suite verifies Zod email rejection and normalization before persistence, login, delivery and recovery lookup.

## Live checks awaiting approval

Each activity below needs explicit approval for its external access or side effects. Use an isolated test database, approved test recipients and synthetic data. Keep credentials, codes, reset links and session cookies out of shared Postman workspaces, exports and logs. Record only sanitized outcomes and timing.

1. **Atlas read-only connectivity.** Confirm the intended non-production database and least-privilege identity privately. Verify TLS connectivity, ping, transaction support and current indexes. Check for duplicate keys before adding unique indexes. Stop on conflicts. Do not alter Atlas access controls.
2. **Index provisioning.** Obtain separate approval for collection creation and each missing index in the table below. Compare key order, uniqueness and TTL settings against current definitions. Provision only missing approved indexes, then list them again. Avoid automatic synchronization or dropping indexes. TTL cleanup can lag, so verify application expiry independently.
3. **Server and writes.** Obtain startup approval and separate authorization for disposable accounts, messages, counters, token records and cleanup. Confirm APP_URL and NextAuth's effective public origin match the approved host. Verify HTTPS production cookies in a controlled HTTPS environment. Even availability and login requests can write counters. Ensure no real provider credentials are active for provider-independent checks. Registration can trigger email and needs delivery approval first.
4. **Postman and Resend.** Use a local unsynced collection and a separate cookie jar per account. Send the exact APP_URL origin for writes. Follow the sequence below with approved inboxes. Inspect delivery outcomes without recording message secrets.
5. **OpenRouter.** Approve a bounded number of free calls separately. Exercise one request per approved model with only the fixed prompt, using isolated approved configuration. Keep pricing ceilings at zero and provider fallback disabled. Confirm three distinct schema-valid questions with source `ai`. A response with source `fallback` demonstrates recovery only. Verify the provider reports zero cost. Stop on unexpected routing or cost. Do not exhaust provider quotas to test throttling.
6. **Release checks.** Resolve strict declaration errors, rerun offline checks and obtain separate approval for any registry audit or production build retry. B-001 (production build spawn EPERM) and W-001 (ESLint peer warnings) remain open. Review the earlier optional dependency warning W-002 separately. Require explicit backend acceptance before Phase 11.

### Expected indexes

Each collection also has its MongoDB primary key. Verification and password reset use the user ID as the primary key. Rate-limit IDs are keyed digests.

| Collection | Additional keys | Options |
| --- | --- | --- |
| users | username ascending, email ascending | Two separate unique indexes |
| messages | recipient ascending, createdAt descending, _id descending | One compound index |
| verification_challenges | purgeAt ascending | TTL 0 seconds |
| password_resets | tokenHash ascending | Unique |
| password_resets | expiresAt ascending | TTL 0 seconds |
| rate_limits | expiresAt ascending | TTL 0 seconds |

### Postman sequence

- Check username availability, register two users, repeat a registration and compare generic responses. Test unverified login, wrong browser, resend at 60 seconds, old code rejection, five failed attempts, expiry at five minutes, successful verification, replay and welcome delivery. Preserve the original registration cookie until verification.
- Fetch `GET /api/auth/csrf` with the same cookie jar before submitting form data to `POST /api/auth/callback/credentials`. Check session identity, invalid credentials, missing or mismatched CSRF, disallowed Origin, cookie flags and sign-out. Check private routes without a session.
- Compare forgot-password responses for known and unknown addresses. Check replacement link invalidation, 15-minute expiry, concurrent redemption, password-change notification and old-session rejection using a second jar. Require exactly one successful redemption.
- Read the profile and acceptance settings. Try submissions before and after opt-in, concurrent opt-out, pagination with equal timestamps, marking read and deletion. Try another recipient's ID and verify no mutation. Inspect stored synthetic messages for absence of sender metadata. Verify notification opt-in and best-effort delivery.
- Exercise malformed JSON, duplicate query fields, operator objects, oversized bodies and rate limits with bounded requests. Check actual response headers. Confirm the ingress overwrites visitor headers. Outside trusted Vercel ingress the AI visitor bucket is shared.
- Record transaction outcomes, delivery counts and HTTP statuses. Request separate cleanup authorization for the exact test records. Do not remove collections.

### AI evidence

The follow-up run added 16 cases in the environment and suggestions suites. Both model IDs passed direct configuration checks. The mocked requests enforce zero prompt, completion and request price ceilings and disable provider fallbacks. The suite checks concurrent visitor limits (3 per minute), the shared minute budget (10), daily limits (5 per visitor and 40 global), UTC midnight reset and failed-call accounting. These checks verify outgoing request settings and local decisions. Actual billing and MongoDB isolation require separate live verification.

[OpenRouter's free NVIDIA listing](https://openrouter.ai/nvidia/nemotron-3.5-super-vl:free) documents JSON Schema support and zero token prices. [OpenRouter's Structured Outputs guide](https://openrouter.ai/docs/guides/features/structured-outputs) describes Responses API text.format. NVIDIA discloses logging on the free endpoint. Only fixed, non-personal input is permitted. The preferred model is `nvidia/nemotron-3.5-super-vl:free`. The default remains `openrouter/free` when AI_MODEL is blank. Neither model is a fallback for the other. Mocked tests cover both IDs, paid-model rejection, invalid output, provider failure and daily limits. Live availability and schema compliance remain unverified.
