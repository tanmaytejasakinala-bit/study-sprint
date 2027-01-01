# Contributing to StudySprint

Use Node.js 22.18 or newer. Install locked dependencies with `npm ci`, run `npm test`, and verify the production build with `npm run build`. Run `npm run dev` to reproduce browser issues locally.

Useful review areas:
- session and date validation, especially timezone boundaries;
- recovery from corrupt data, blocked browser storage, and failed writes;
- keyboard navigation, accessible labels and small-screen forms;
- reproducible documentation and regression tests.

Use fictional sessions and subjects; never submit real study records or screenshots containing personal identifiers. Report expected and actual behavior, the browser/version, and a minimal reproduction. Keep pull requests focused and describe limitations and test outcomes.

This publicly visible repository does not yet declare a redistribution license. Contact the owner before redistributing or integrating its code; third-party assets have their own terms.
