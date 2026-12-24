# Amplify Gen 3 toolkit evidence

[Live rehearsal](https://doorway-rehearsal.amplify.app/) · [Captioned local demo](https://youtu.be/HRWUH6wJUFo)

This source snapshot is a local reference, not a certificate of the current
hosted revision or current AWS usage.

The deployment team also verified append-only history and reported no
console errors. The sync measurement is one observation, not a latency SLA.
The new close controls and optional pinned ticket are separate from that run.

## aws-amplify agent skill usage

The version 3 skill guided adding a backend to the existing static build,
generating a migration, configuring email/password Auth with sign-up disabled,
and mapping Data API grants and owner-only RLS to client calls. The references
and CLI output below record the steps; the skill itself is not a runtime dependency.

## Local scaffolding (2026-12-17 UTC)

Used the installed `aws-amplify` skill (version 3), following
`backend-local-setup.md` for adding a backend to an existing static site.
AWS CLI reported `aws-cli/2.44.3` (Linux aarch64).

```sh
AWS_AMPLIFY_TELEMETRY=0 aws amplifygen3 local backend add --skip-install --output json
```

Sanitized output excerpt:

```json
{"ok":true,"data":{"app":"doorway-rehearsal","type":"fullstack","config":"amplify.jsonc (updated)"}}
```

The CLI updated [amplify.jsonc](amplify.jsonc) with email/password auth
and preserved the static build command. The generated machine-local
configuration and secrets directory are ignored. The Git commit that
introduces this document is the scaffolding checkpoint.

`aws amplifygen3 local run --output json` returned
`container_runtime_not_found`: Docker's daemon socket was not accessible
to the current user. The migration was subsequently
tested on embedded PostgreSQL and applied on the hosted backend.

## Milestone 1: Docker-free implementation and checks

AWS Amplify skill references used: backend-migrations-create, backend-auth-config,
backend-auth-grants-rls, backend-auth-data-api and backend-sdk-auth/client.

`aws amplifygen3 local migration create --description doorway_publications --output json`
returned `ok: true` and generated
`migrations/20261220234952_doorway_publications.sql`.

- `npm test`: 25 passed, including the migration on embedded Postgres (PGlite),
  with simulated Amplify database roles and auth.uid(). Verified owner writes,
  non-owner denial, signed-out write denial, no anonymous listing or history,
  token-scoped current-snapshot reads, stale-write refusal and history immutability.
- `npm run build:static -- "$(mktemp -d)"`: passed without backend configuration.
- `AMPLIFY_BACKEND_URL=https://example.invalid AMPLIFY_BACKEND_PUBLISHABLE_KEY=fixture npm run build:static -- "$(mktemp -d)"`:
  passed with the browser SDK bundled. The endpoint was not contacted.
- Guest polling is 7.5 seconds in a foreground tab. The link capability is in the
  URL fragment and the read RPC POST body; Postgres stores only its digest.
  Only explicitly shared/applied snapshots are sent to the backend.

## Optional signed-out demo

Build with `AMPLIFY_BACKEND_URL` and `AMPLIFY_BACKEND_PUBLISHABLE_KEY`.
Set `DOORWAY_DEMO_GUEST_URL` to an HTTPS guest URL ending in
`/lab-ticket.html#ticket=<64 lowercase hex characters>`. The build extracts
only the ticket and opens it on this site. Omit the variable to hide the link.
**Every visitor can read the pinned snapshot.** Use a dedicated fictional venue,
never a private guest ticket. No organiser credential belongs in the build.
To retire the demo, close the guest link and remove the variable on the next build.

Close guest link calls `doorway_apply` with the expected revision and SQL NULL.
The migration records the closure in history and disallows further publication
to that link. Confirm on the next hosted release with a disposable ticket:
close it, refresh the guest, and check history. Repeat by switching plans
and importing a valid drill. Verify that failed closure leaves the plan intact.

Every three days during judging, manually open a dedicated non-sensitive demo
guest link in a fresh tab, confirm a successful Data API response, then close
it to stop polling. Confirm on the approved Basic account that the read counts
as activity and that usage stays within the included allowance. If the backend
is paused or quota is near exhaustion, do not auto-resume or upgrade; retain
the static demo and ask the owner. This snapshot does not install or verify a scheduler.
