# Controlled SMTP email

Implemented in `backend/growth/email.js`, `backend/growth/email-check.js`, `backend/growth/smtp-capture.mjs` and the encrypted outbox worker. Nodemailer 11.4.1 is loaded dynamically only when no transport is injected. No deployment or real SMTP validation has occurred.

## Adapter contract

```js
import { sendCapturedMail } from './email.js';
const { messageId } = await sendCapturedMail(
  { id: job.id, message: { email, token, purpose, expiresAt } },
  { env: process.env, transport },
);
```

`transport` is optional and implements asynchronous `sendMail(mail)`. Inject it for unit tests without constructing a network transport. Explicit configuration is required even with injection. The input ID must be a UUID; the token must be 64 lowercase hexadecimal characters; the recipient must be one plain email address without control characters, display names or address lists. Supported purposes are `recover`, `confirm` and `invite`; absent purpose means recovery, matching the existing recovery payload. Arbitrary input headers, attachments, CC, BCC, URLs and other message fields are never forwarded. Bodies contain only fixed plaintext and the token. `expiresAt` is accepted but not rendered or enforced: the integrating worker must drop expired jobs before calling the adapter.

The outgoing RFC Message-ID is `<growth-UUID@growth.local>` (UUID lowercased), stable across retries. The adapter returns it only when the transport reports the identical Message-ID, exactly the intended recipient accepted, and no rejected recipients. SMTP acceptance is not proof of inbox delivery. Stable IDs assist correlation; they do not guarantee deduplication after a crash between acceptance and database commit. Never log tokens, payloads, credentials or raw transport errors. Catch transport failures at the worker boundary and retain the existing generic failure reporting/retry behavior.

## Configuration

Canonical selector: `GROWTH_EMAIL_MODE`. Missing, `local` or unknown values are rejected by this adapter. The worker must preserve its existing local publisher by default and call this adapter only for explicit `smtp_capture` or `smtp_test`. `NODE_ENV` must be exactly `development` or `test` in either SMTP mode. Never wire the adapter as an unconditional default.

| Setting | `smtp_capture` | `smtp_test` |
| --- | --- | --- |
| `SMTP_HOST` | Exactly `127.0.0.1`, no DNS | Explicit plain hostname/IP, no URL |
| `SMTP_PORT` | Explicit integer 1–65535 | Exactly 465 or 587 |
| `SMTP_FROM` | Plain address; defaults to `growth@example.test` | Required plain address |
| `SMTP_USER`, `SMTP_PASS` | Must be absent/empty | Both required |
| `GROWTH_SMTP_TEST_RECIPIENT` | Not used | Required single controlled address |

Capture uses plaintext loopback without authentication or TLS. External test mode forces both the visible To header and SMTP envelope to the controlled recipient; the original recipient is not included in the rendered message. Port 465 uses immediate TLS; 587 requires STARTTLS. Certificate verification is enabled and TLS 1.2 is the minimum. Configuration is built from an allowlist: no custom SMTP URLs, services, proxies, arbitrary transport options or insecure TLS overrides are accepted. Transport connection/greeting timeouts are five seconds, socket timeout ten seconds; logging/debugging and file/URL content access are disabled.

Real SMTP requires separately supplied user configuration and explicit approval before any connection or send. None has been supplied or used. Unit tests exercise `smtp_test` with injection only.

## Local capture server

Exact location: `backend/growth/smtp-capture.mjs`.

```js
import { startCapture } from './smtp-capture.mjs';
const capture = await startCapture({ port: 0, directory: privateDirectory });
// capture = { server, port, directory, close }
// Bind address is always 127.0.0.1; port 0 chooses an available port.
await capture.close(); // closes active sockets and the listener
```

The directory is created with mode 0700 if absent; existing directories must be owned by the process user, mode 0700 and not symlinks. Use a dedicated private directory rather than changing permissions on a shared directory. Each accepted message is written exclusively to a random `.eml` filename with mode 0600 and synced before the final 250 response. Files contain plaintext tokens: treat them as private fixtures and remove them after testing. This is a local test sink with no forwarding or automatic retention cleanup, not a production SMTP service. Trusted local same-user access to the directory is assumed.

The server supports basic EHLO/HELO, MAIL, RCPT, DATA, RSET, NOOP and QUIT, validates command order, unescapes SMTP dot stuffing, caps message/line bytes at 64 KiB and recipients at 100, and closes idle sockets after ten seconds. It advertises neither authentication nor STARTTLS and rejects both commands. Oversized messages are rejected without publication. Capture port defaults to 2525 in the CLI; programmatic startup defaults to 0.

CLI (use a dedicated directory below your system temporary directory):

```sh
SMTP_CAPTURE_DIR=/tmp/growth-private-smtp SMTP_PORT=2525 node backend/growth/smtp-capture.mjs
```

Configure the separately integrated worker with `NODE_ENV=test`, `GROWTH_EMAIL_MODE=smtp_capture`, `SMTP_HOST=127.0.0.1` and the actual `SMTP_PORT`. No provider credentials are needed. CLI SIGINT/SIGTERM closes connections and the server.

## Verification

Run `node --test backend/growth/email-check.js` from the repository root. Six tests passed locally with Nodemailer 11.4.1. Four use injected transports with no network; two start a disposable loopback capture listener. The restricted execution environment initially denied local listening; the same test command passed after approved local-listener escalation.

Evidence covers purpose rendering, stable IDs, controlled header/envelope redirection for ports 465/587, invalid/missing configuration, production denial, header injection denial, transport/rejection/ID mismatch failures, actual Nodemailer SMTP acceptance, matching captured Message-ID, directory/file permissions, unsupported AUTH/STARTTLS, command ordering, dot stuffing and size rejection. No database, external SMTP endpoint, real credentials or deployment was used. External TLS handshake/certificate failures and provider delivery remain unverified; real-provider checks require separate authorization. The encrypted outbox integration additionally verifies captured delivery, stable Message-ID on retry, expired token deletion and SMTP denial for legacy jobs without token expiry. The locked runtime dependency audit reports zero vulnerabilities.

References: [official Nodemailer SMTP transport documentation](https://nodemailer.com/smtp) and [message configuration documentation](https://nodemailer.com/message), consulted for TLS/STARTTLS, envelope, Message-ID and disabled file/URL access settings.
