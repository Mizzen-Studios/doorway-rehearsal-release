# Doorway Rehearsal

**Find the access gap before doors open.** Rehearse a fictional event, withdraw
a broken step-free route and see which guests can still reach their required
destinations before a check expires. This is not real access guidance.

[Live rehearsal](https://doorway-rehearsal.amplify.app/) · [Captioned local demo](https://youtu.be/uPogr3_VqCY)

This source snapshot is a local reference, not a certificate of the current
hosted revision or current AWS usage.

## Related work

[AccessAble](https://www.accessable.co.uk/) offers detailed access guides;
[Wheelmap](https://wheelmap.org/) maps wheelchair accessibility. Doorway
Rehearsal complements that planning information: before doors open, test
two failures together; on the day, propagate one changed dependency to
every affected route and check it at the time the guest will need it.

## Run locally

Requires Node 24 and npm. No AWS credentials or Docker for this path.

```sh
npm ci
npm start
```

For the local Node server, follow the Venue Lab link from the printed URL.
On Amplify or a static build, open the site root (`/`). Choose **Play the
rehearsal**, or **Build your own venue**. Keep the local server on loopback.
For a static-only build run `npm run build:static` in a fresh checkout; serve
the resulting `dist/` over HTTP. It includes the full fictional rehearsal
and same-browser practice links without a backend.

```text
Bundled route model -> Venue Lab (private draft) -> audit / manual notice
                               |
                         explicit Apply
                               |
            Amplify Gen 3 Auth -> PostgreSQL owner RLS
                               -> current snapshot + publication history
                               -> token-scoped read RPC <- guest polling
```

The signed-out fallback never requires the backend. Online links are bearer
links: share only with intended guests. They carry no draft or account access.
[Amplify Toolkit evidence](TOOLKIT-EVIDENCE.md) records the CLI, migration,
tests, demo-link configuration and live verification.

## Verification

`npm test` checks the model and real embedded PostgreSQL with test roles.
Run the browser suites with Chromium. See the [demo runbook](DEMO.md)
for the two-device flow and the difference between a draft and Apply.

## Pre-event audit and benchmark

**Find the access gap before doors open.** In Venue Lab, open Pre-event access
audit. Choose an arrival and a travel profile, then try a lift, toilet, entrance,
or paired disruption using your venue's named checks. Each required destination
shows the route status and deadline; the smallest fix is rechecked in the model,
not verified in the physical venue. Nothing in this audit goes to guests.

Run `node scripts/benchmark.mjs 1210`. Across 300 seeded fictional trips
(600 required-destination decisions), there were 170 gaps. The stale notice
caught **0/170**; a correctly maintained notice and the audit each caught
**170/170**, with no verdict errors in either. This reproduces the direction of
the 10 December null result: there is no guest-decision advantage over a perfectly
maintained notice. The maintained comparison is deliberately given the same
failure, expiry and trip facts. This is a synthetic check, not a field trial.

### Related work

Ghost Routes (Kiroween) and StepFree Atlas are adjacent accessibility projects
identified in the brief. Doorway Rehearsal focuses on organisers stress-testing
a venue plan before opening: shared dependencies, paired outages, and checks
that expire before a guest reaches a required destination. No code, copy or
assets from either project were reused. We do not make claims about their feature sets.

## Accessibility checks

Chromium Playwright on the organiser and guest flows: zero axe violations with
WCAG A/AA tags, keyboard-only start and focus handoff, 320 px layout and a 200%
CSS zoom reflow check, reduced-motion emulation, and stale directions removed
when offline. The guest status uses a polite live region; text conveys the
verdict without relying on colour. Run `node test/accessibility-browser.mjs`.
This is a scoped check, not WCAG certification or a substitute for testing
with real assistive technology and disabled participants.
