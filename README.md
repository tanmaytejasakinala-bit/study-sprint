# StudySprint — Smart Study Planner

[![StudySprint CI](https://github.com/tanmaytejasakinala-bit/study-sprint/actions/workflows/ci.yml/badge.svg)](https://github.com/tanmaytejasakinala-bit/study-sprint/actions/workflows/ci.yml)

StudySprint is a browser-local study planner that helps students track study sessions, review their weekly study-hours goal, and identify subjects they may want to revisit. It was built for IAIB 2026 (education track).

## Features

- Log, edit and delete sessions by date, subject, topic, duration and self-reported confidence.
- View total study time and progress for the rolling seven-day window.
- Review subject totals, confidence ratings and reminders based on recorded sessions.
- Search and filter session history by subject, topic and date range.
- Start with a fictional sample week and store changes locally in the browser.

The confidence rating and reminders reflect user-entered practice data; they do not diagnose academic ability or guarantee learning outcomes.

## Run locally

Use Node.js 22.18 or newer and npm. No API key is needed.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. For the production server:

```sh
npm run build
npm run start
```

## Tests

```sh
npm test
```

Tests cover date math, session and goal validation, rolling summaries, subject reminders, filtering, sorting, and browser-storage error handling. CI uses the locked dependencies, runs the tests, and checks the production build. The native Node TypeScript runner strips types; Next's production build performs the project's TypeScript checks.

## Privacy and persistence

StudySprint saves sessions in browser local storage under `studysprint.state.v1`. It does not require an account or synchronize across devices. Clearing browser data or resetting the sample week can remove stored sessions. Avoid real personal identifiers in demo data, screenshots or bug reports. Browser local storage is not secure encrypted storage. If corrupted data is detected, the app reports the problem and does not automatically overwrite it; explicit reset replaces it with fictional sample records only if the replacement write succeeds. A failed reset does not first delete the previous record.

## Project layout

- `src/app/` — page, layout and styles
- `src/components/` — dashboard, forms, session history and detail views
- `src/lib/study.ts` — date, validation, filtering and summary logic
- `src/lib/storage.ts` — browser-local persistence and error handling
- `tests/` — regression tests using fictional data
- `public/`, `decks/`, `exports/` — original demo and presentation materials

## Contribution and license status

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md). Report a reproducible problem through [GitHub issues](https://github.com/tanmaytejasakinala-bit/study-sprint/issues). Include the browser, version, expected behavior and a fictional example. For proposed changes, run tests and the production build first. The repository is publicly visible; a redistribution license has not been declared. Contact the owner before redistribution or incorporating the code elsewhere.
