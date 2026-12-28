# Database foundation

MongoDB stores documents in collections. MongoDB Atlas is the hosted service
planned for this project. Mongoose maps TypeScript application data to those
documents. A schema describes fields, conversions, validators and indexes.
A model is the compiled interface for constructing documents and issuing queries.
Document construction and validation can happen entirely in memory.

## Files and execution flow

| File | When it runs and what it does |
| --- | --- |
| `src/types/database.ts` | Defines UserRecord and MessageRecord for the compiler. The hash is optional in query results but required when creating a user. |
| `src/lib/db.ts` | Import establishes a process-local cache. Calling connectDatabase starts or joins an explicit connection attempt. |
| `src/utils/database-error.ts` | Converts a duplicate-key error or another failure into a new safe error without the original message, key values or cause. |
| `src/models/user.model.ts` | Declares the users schema, then looks up or compiles User on Mongoose's default connection. |
| `src/models/message.model.ts` | Declares the messages schema and inbox index, then looks up or compiles Message. |
| `tests/unit/db.test.ts` | Replaces configuration and the driver with mocks. Controls when connections resolve or fail and reloads the module while a request is pending. |
| `tests/unit/user.model.test.ts` | Constructs synthetic users and tests normalization, required fields, serialization, indexes and model reuse. |
| `tests/unit/message.model.test.ts` | Validates in-memory messages, anonymous field restrictions, recipient IDs, content limits, index order and model reuse. |
| `docs/database.md` | Explains the intended server workflow and the boundary between declarations and live database operations. |

## Connection lifecycle

1. A future Node.js server service calls and awaits `connectDatabase()` before
   using a model. Importing these files does not call the driver or read a URI.
2. Concurrent callers receive the same pending promise. An open connection
   is reused. If the default connection is already opening, the helper waits
   for it. Calls during shutdown fail safely.
3. A fresh attempt reads the URI through `getMongoUri()` and opens Mongoose's
   default connection with a five-second server selection timeout. Command
   buffering, automatic collection creation and automatic indexes are disabled.
4. Success caches the connection. Failure clears the cached connection and
   throws a sanitized error. The pending promise is cleared after settlement.
   A later request can retry. There is no automatic application retry loop.

The cache lives on globalThis to survive Next.js module reloads within one
runtime. Separate processes and serverless instances each own their pool.
Do not disconnect after each request. Restart the runtime after changing
credentials or schemas so an existing connection or compiled model is replaced.

## Users and messages

One user can receive many messages. Each message has its own generated BSON
ObjectId and stores the user's ObjectId in the immutable recipient field.
The User reference enables population. It does not enforce existence, ownership,
acceptance settings or cascading deletion. Future services must check those
conditions and scope every private read or mutation to the authenticated user.
Keeping messages separate avoids an ever-growing array in the user document.

- **Users** have trimmed, lowercase usernames (3–30 ASCII letters, digits or
  underscores) and trimmed, lowercase email addresses. Verification and message
  acceptance both start false. Mongoose maintains createdAt and updatedAt on
  writes. A future registration service must supply a bcrypt hash. The format
  check cannot prove a password was hashed securely.
- **Secrets** stay outside normal results. passwordHash uses select:false.
  The default document toJSON and toObject transforms remove both email and
  passwordHash. Email remains accessible for server workflows. Lean queries,
  aggregation and explicit projections need their own safe field selection.
  Return only approved response fields. Never log raw documents or driver errors.
- **Verification and recovery** can use the immutable user ID to associate
  future short-lived challenge records. The user document has no plaintext
  code, reset token or challenge workflow. Review those schemas separately.
- **Messages** start unread, carry createdAt only and accept 1–1,000 trimmed
  UTF-16 code units of text. Unknown fields are rejected. There is no sender,
  IP address or device field. The message itself could contain personal details.
  Treat content as untrusted plain text. Future endpoints must validate inputs
  before model construction and use update validators for query updates.

## Indexes and release gates

Separate unique indexes on username and email protect normalized identifiers
against concurrent duplicate inserts once built. Unique is an index declaration,
not a Mongoose validator. The inbox index orders recipient ascending, createdAt
descending and _id descending. Filter by recipient and sort by creation time
and ID for stable newest-first pagination even when timestamps match.

Phase 3 only declares these indexes. Before enabling writes, obtain separate
approval to check existing data for normalized collisions, create and verify
indexes in an isolated database, then test actual uniqueness, timestamps,
authorization and query plans. No Atlas connection, collection creation,
index creation or persistence test was performed. See [validation status](validation-status.md).
