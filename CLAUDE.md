# CLAUDE.md

When reporting to me, be extremely concise; sacrifice grammar for concision.

- Aashray member app (Expo, Expo Router). The backend is authoritative for business rules: check it before changing app logic to match a guess.
- `npm run check` proves a change on an iPhone and an Android phone, and `git push` is refused without it. Tests are in `e2e/flows`; `e2e/README.md` says how to write one. A new feature needs one.
- Routes, stores, API wrapper, versions: read `src/` and `package.json`; they are the source of truth.
- `npm run lint:guards` checks the auth-guard rule (every `Stack.Protected` / `Tabs.Protected` has `redirectTo`). It is green today; full `npm run lint` already fails on older errors.
