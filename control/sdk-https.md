# Remote SDK for an existing browser

The control service offers REST and stateless Streamable HTTP MCP on the same
bot-scoped permission list. It is off until the operator creates
`sdk-access.json`. The original task allowlist, dashboard login and control
Bearer credentials do not grant access to these routes.

## Enable on the control host

Use the checkout named in `systemctl cat rs-sdk-control.service`. It must
contain this revision and the selected bot's local `bots/<name>/bot.env`.
The GitHub sync checkout can be separate. Do not copy credentials into Git.

1. From that checkout, run `bun install --frozen-lockfile` and
   `bun test control/sdk-service.test.ts`.
2. In the caller's secure credential store, provision an independent random
   32-byte token encoded as 64 lowercase hex characters. Compute the lowercase
   SHA-256 hex digest of the complete header value `Bearer <token>` with
   exactly one space and no newline. Only this digest goes to the host.
   Keep the token out of chat, shell arguments, source and URLs.
3. As the service user, create the initial grant. This example grants bank
   inspection and transfer methods for one character. Omit the last two
   methods to restrict transfers. The generator refuses to overwrite a grant.

```sh
bun control/configure-sdk.ts "A Pirate" "$HEADER_SHA256" \
  sdk.getInventory sdk.getBankItems sdk.getBankItem sdk.isBankOpen \
  sdk.getStateAge sdk.waitForTicks bot.openBank bot.closeBank \
  bot.withdrawItem bot.depositItem
```

4. When the control service is idle, restart `rs-sdk-control.service`.
   Its in-memory sessions, tasks and request history do not survive a restart.
   The installed HTTPS proxy already forwards small requests. To allow
   request bodies up to 64 KiB on the hostname, run the following after
   checking that the hostname uses the project's HTTPS include directory.

```sh
sudo install -m 0644 control/sdk-https.conf /etc/nginx/rs-sdk-control/https/sdk.conf
sudo nginx -t && sudo systemctl reload nginx
```

5. Configure a server-side client with the HTTPS origin and
   `Authorization: Bearer <token>`. Use `/v1/sdk/mcp` for clients supporting
   Streamable HTTP with a stored Bearer header. An ordinary Fleet Desk
   browser session cannot supply this credential. No OAuth provider is
   included. Validate tool discovery and read `sdk_bots` before attaching.

The config is `{ "sha256": "<header digest>", "grants": [{ "bot": "Example",
"methods": ["sdk.getInventory"] }] }`. One token covers all listed grants.
Edit the owner-only file to change the scope. Remove it and restart the API to
disable access. Keep the method list narrow. Actions such as travel can use
items or change equipment. See the [method registry](sdk-methods.ts) and
[SDK signatures](../sdk/API.md). Only listed JSON-compatible methods are
available. No remote shell, imports, filesystem, network or game credentials
are supplied to the QuickJS guest.

## Call the API

All paths below have prefix `/v1/sdk`. Send JSON objects with POST requests.
MCP tools take the same fields with `id` as an argument for run operations.

| Route | Tool | Request |
| --- | --- | --- |
| GET /bots | sdk_bots | Scoped characters, availability and frame age where available |
| GET /methods | sdk_methods | Positional arguments and return types per character. Optional arguments end in ? |
| POST /connect | sdk_connect | `{"bot":"A Pirate"}` returns a session ID and observed tick |
| POST /call | sdk_call | `{"session":"...","requestId":"read1","method":"sdk.getInventory","args":[]}` |
| POST /execute | sdk_execute | `session`, `requestId`, TypeScript body in `code`, optional JSON `args` |
| GET /runs/{id} | sdk_run | Status, result, logs, timing, call count and final tick |
| POST /runs/{id}/cancel | sdk_cancel | `{}` stops further SDK waits and sends |
| POST /disconnect | sdk_disconnect | `{"session":"..."}` cancels the active run and closes only the SDK connection |

A bank inspection request can use the following function body. Return and
log JSON values. Await actions in order. Reads such as getBankItems are
synchronous. Inspect action results even when the run itself completed.

```ts
if (!sdk.isBankOpen()) {
    const opened = await bot.openBank();
    if (!opened.success) throw Error(opened.message);
}
const items = sdk.getBankItems();
console.log("Stacks", items.length);
return items.map(({ slot, id, name, count }) => ({ slot, id, name, count }));
```

For a transfer pass the observed item object so the service checks slot,
ID and count before dispatch. A bare withdrawal slot selects its current
occupant. Use exact quantities or -1 for all and verify the new state.
No native bank drag method is exposed.

Connect resolves the existing Fleet Desk gateway from the same runtime route
manifest as the dashboard, falling back to the hosted gateway when there is
no live private route. It checks the selected gateway's status before
attaching and waits for a new tick. Private gateway status requires the
per-session bearer key; older fleet pools without this endpoint fail closed.
It never launches a client or auto-reconnects. Release the bot's active
activity/controller while retaining its live game client before attaching. This service serializes
its own leases. The external gateway has last-controller-wins semantics,
so a separate controller could race the status check or preempt a lease.
A missing or busy client returns 409, an attach failure returns 503.

A run returns an ID. Poll until completed, failed or cancelled. The same
session, requestId and identical JSON replay the receipt while retained.
Changed requests need a new ID. There is one run at a time per character.
Cancellation cannot recall packets already sent. Inspect state before
retrying an uncertain action. Disconnect in a finally block.

Idle sessions expire after 120 seconds. Runs default to 60 seconds, with
`timeoutMs` from 100 to 300000. Source is limited to 24576 characters.
QuickJS gets 16 MiB of heap, a 300 ms uninterrupted CPU slice and a
2 second total CPU budget excluding waits. A run accepts up to 2048
SDK calls, 64 bounded log entries and a 1,048,576-character result limit.
The service retains up to 128 runs for ten minutes in memory.
