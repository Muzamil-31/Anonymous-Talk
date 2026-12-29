# Server environment

Keep local credentials in the ignored root environment file. Use only
placeholders and nonsecret defaults in the tracked `.env.example` template.
Never copy credentials into the template, logs, examples or variables
prefixed with `NEXT_PUBLIC_`.

Next.js loads the environment for the application. No additional loader is
required. Import getters only in server modules, and call them when a feature
needs its settings. The static home page requires no configuration.

| Getter | Key | Local check |
| --- | --- | --- |
| `getMongoUri()` | MONGODB_URI | Standard MongoDB TCP host list or SRV hostname with no explicit port |
| `getAppUrl()` | APP_URL | HTTP or HTTPS origin without credentials, path, query or fragment. Returns a normalized origin |
| `getBrevoConfig()` | EMAIL_PROVIDER, BREVO_API_KEY, EMAIL_FROM | Requires `brevo`, a nonempty key of printable ASCII characters without spaces, and a valid sender address. Returns `apiKey` and `sender` with an email address and optional name |
| `getAuthSecret()` | AUTH_SECRET | At least 32 characters, without surrounding whitespace |
| `getOtpSecret()` | OTP_SECRET | Same minimum and whitespace policy |

For transactional email, set `EMAIL_PROVIDER=brevo` and keep `BREVO_API_KEY`
server-side. Use a sender verified in Brevo for `EMAIL_FROM`. Both a bare
address and a display name with an address are supported, for example
`EMAIL_FROM="Anonymous Talk <verified-sender@example.com>"`. Replace the
example address with your verified sender in the local environment file.

Generate `AUTH_SECRET` and `OTP_SECRET` independently with a secure random
source. Each reader
rejects equality if the other value exists. A missing unrelated secret does
not block the requested feature. Length and inequality cannot prove randomness
or independent generation. Use HTTPS for production links.

The URI checks cover common TCP and Atlas connection formats. Unix sockets
are outside this project's scope. Connection options, DNS, mailbox ownership,
credentials and service reachability require separate authorized checks.

## Testing without credentials

The getters accept an explicit environment object. Unit tests pass synthetic
values on every call. The Vitest configuration disables Vite environment-file
loading with `envDir: false`. The configuration suite mocks the server marker
only within that file. A separate isolated test imports the module with its
real marker in a plain Node context and expects rejection. This checks the
marker and does not replace a Next.js client bundle check.

Use only sanitized errors for internal diagnostics. Return a generic public
failure for configuration problems. Never serialize the input or a raw Zod error.
