This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
## Autonomous Development Workflow

* When a task is clearly specified, inspect the relevant code, implement the solution, and verify it. Do not stop after providing a plan.
* Avoid asking routine questions when a reasonable implementation decision can be made from the existing codebase.
* Before editing, inspect the relevant files and identify existing functionality that must be preserved.
* Keep changes focused on the requested task. Avoid unrelated refactoring and unnecessary dependencies.
* After implementation, review the changes for regressions and unintended modifications.
* If a command fails, investigate the cause, fix issues introduced by your changes, and rerun the appropriate checks.
* Report completed changes, verification results, and anything requiring manual testing. Never claim a test passed unless it actually ran successfully.

## Nest Product Requirements

* Nest is a shared-laundry management application for PGs and hostels.
* The default property should have two washing machines.
* Support different property inventories, including zero, one, two, three, six, eight, ten, and future machine counts.
* Keep machine IDs stable and ensure inventory is scoped to the correct property.
* Ensure dashboard counts, availability indicators, machine lists, filters, and machine details use consistent inventory data.
* Prevent unsafe removal of machines with active sessions.
* Do not automatically mark machines as available solely because a session timer reaches zero.
* Clearly distinguish mock/local functionality from implemented backend functionality.
* Do not claim physical-device testing was completed unless it actually was.

## Nest Design Guidelines

* Preserve the existing forest-green, warm-cream, white, and sage color palette.
* Maintain a clean, modern, mobile-first interface.
* Optimize the primary experience for properties with two washing machines while supporting three or more.
* Follow existing component patterns and the current project structure.

## Safety and Scope

* Do not delete project files, important assets, or user data without explicit authorization.
* Ask before destructive or irreversible operations, including rewriting Git history or deleting substantial amounts of data.
* Do not modify unrelated projects or files outside the Nest workspace unless explicitly required.
* Never expose secrets, credentials, API keys, or passwords.
* Do not claim that a feature works across multiple devices unless its synchronization mechanism has been implemented and verified.
