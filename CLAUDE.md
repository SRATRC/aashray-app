# CLAUDE.md

When reporting to me, be extremely concise; sacrifice grammar for concision.

- Aashray member app (Expo, Expo Router). The backend is authoritative for business rules: check it before changing app logic to match a guess.
- No test framework is configured. Prove a UI change in the running app.
- Routes, stores, API wrapper, versions: read `src/` and `package.json`; they are the source of truth.
- `npm run lint:guards` checks the auth-guard rule (every `Stack.Protected` / `Tabs.Protected` has `redirectTo`). It is green today; full `npm run lint` already fails on older errors.
