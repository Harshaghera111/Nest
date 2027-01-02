# Nest Development Status & Technical Handoff

**Last Updated:** January 2, 2027 (Phase 6 — Full App Visual Redesign)  
**Stack:** Expo SDK ~58.1.5 · React 19.3.0 · React Native 0.88.2 · Expo Router ~58.1.2 · TypeScript ~6.0.3 · Supabase (`@supabase/supabase-js`)  

Nest is a shared-laundry management SaaS for PGs and hostels. This document is the source of truth for what is **server-backed**, what remains **demo-only**, and what still needs **manual device verification**.

---

## 1. Current Status at a Glance

| Layer | Status | Notes |
| :--- | :---: | :--- |
| Supabase schema + RLS + RPCs (Phases 1–4) | **Implemented** | 5 migrations + seed in `supabase/`. Phases 2–4 migrations require execution in the Supabase SQL Editor. |
| Auth, onboarding, property join/create, profile setup | **Server-backed** | Supabase Auth email/password, invite-code join, owner create-property RPC, profile persistence. |
| Washing machines + inventory CRUD | **Server-backed** | Property-scoped, stable IDs, 0/1/2/3/6/8/10+ machines supported. Default seed inventory for a new property is two machines. |
| Wash sessions (start / active / complete) | **Server-backed** | Atomic RPCs with row locking. Machines are **never** auto-released when a timer hits zero. |
| Realtime sync | **Server-backed** | Single active-property channel (machines, wash_sessions, property_members, invite_codes) with foreground refresh fallback. |
| Owner / Admin console | **Server-backed** | Dedicated management-only area (`/owner`): Console (live sessions + force-complete), Residents & Invites, Machines, Activity, Profile. Owners/admins are role-routed away from resident wash tabs and residents cannot enter owner routes. All mutations guarded by RLS + RPCs. |
| Usage History + wash levels | **Server-backed** | Derived from completed `wash_sessions` for the active property. Nothing gamified is stored separately. Streaks, quests, and badges also recompute from server history. |
| Drying spaces | **DEMO ONLY** | Static `DRYING_SPACES` array + simulated reservation alerts. Clearly labelled DEMO throughout the UI. |
| Push notifications | **Not implemented** | UI states "Coming soon" / "not connected" honestly. |
| Phase 5–6 "Nest, quietly considered" UI redesign | **Implemented** | Warm-paper/cream surfaces, light editorial headers, deep pine anchors, restrained status colors, thin borders, minimal shadows, icon-based UI, XP levels, streaks, quests, badge shelf, and management-only owner console. |
| Live multi-device runtime verification | **Pending manual test** | Requires the user's Supabase project with all migrations applied and signed-in devices. |

---

## 2. Architecture & Important Locations

```
Nest/
├── app.json                      # Expo config (Nest branding, icons, splash, scheme)
├── assets/images/
│   ├── icon.png                  # Nest app icon (forest + washer pod)
│   ├── splash-icon.png           # Nest splash mark
│   ├── android-icon-*.png        # Android adaptive icon foreground/background/monochrome
│   ├── favicon.png               # Web favicon
│   └── laundry-room.jpg          # Laundry room illustration (M1–M3 hotspots)
├── supabase/
│   ├── migrations/
│   │   ├── 20261109000001_initial_nest_schema.sql
│   │   ├── 20261109000002_rls_and_policies.sql
│   │   ├── 20270101000004_phase2_security_and_membership.sql
│   │   ├── 20270101000005_phase3_server_data_and_machine_rpcs.sql
│   │   └── 20270101000006_phase4_realtime_and_admin_tools.sql
│   └── seeds/20261109000003_seed_green_nest.sql
└── src/
    ├── app/
    │   ├── _layout.tsx           # Root stack: Supabase session restore, route guards, Realtime lifecycle
    │   ├── onboarding.tsx        # 3-slide onboarding (drying slide explicitly marked DEMO PREVIEW)
    │   ├── (auth)/               # login, signup, join-pg, profile-setup
    │   ├── owner/                # Owner/admin management-only console (role-guarded tabs)
    │   └── (tabs)/
    │       ├── index.tsx         # Home — Nest Laundry World dashboard
    │       ├── laundry/          # Laundry Room, Machine Detail, Manage Machines
    │       ├── session/          # Active Session mission control
    │       ├── drying/           # Drying Spaces — DEMO PREVIEW ONLY
    │       └── profile/          # Profile, Usage History, Owner Tools
    ├── components/
    │   ├── app-tabs.tsx          # Resident bottom tabs (native) with Nest icons
    │   ├── app-tabs.web.tsx      # Resident web tab chrome
    │   ├── owner-tabs.tsx        # Owner console bottom tabs (native)
    │   ├── owner-tabs.web.tsx    # Owner console web tab chrome
    │   └── ui/
    │       ├── NestWorld.tsx     # Phase 5 gamified UI primitives
    │       └── FormField.tsx     # Auth inputs + primary button
    ├── constants/theme.ts        # NestColors (legacy) + NestWorld (Phase 5 palette)
    ├── data/mockData.ts          # Types, cycle presets, DRYING_SPACES demo data, session timing helpers
    ├── hooks/                    # useActiveProperty, useSessionHistory, useOwnerTools
    ├── lib/
    │   ├── supabase.ts           # Supabase client (AsyncStorage persistence + AppState refresh)
    │   └── gamification.ts       # Truthful levels, streaks, quests, and badges from server history
    └── store/
        ├── authStore.ts          # Supabase auth, profile sync, sign-out
        ├── workspaceStore.ts     # Properties/memberships, active property selection
        ├── inventoryStore.ts     # Server-backed property inventory + active session
        ├── sessionHistoryStore.ts# Server-backed completed sessions
        ├── propertyStore.ts      # Join/create property, invite codes
        ├── propertyAdminStore.ts # Owner/admin snapshot + RPC wrappers
        ├── realtimeStore.ts      # Supabase Realtime channel manager
        └── appState.ts           # Onboarding flag + cached profile helpers
```

---

## 3. Data Integrity Rules (Non-Negotiable)

1. **Property scoping** — Machines, sessions, history, and levels are always scoped to the active `propertyId`.
2. **Stable machine IDs** — Server UUIDs persist across edits; deleting a machine never affects other properties.
3. **No auto-release** — A timer reaching zero moves the session to "Done" (collect your clothes) but the machine remains occupied until the resident (or an owner/admin force-complete) completes the session.
4. **Active-session guards** — Machines with an active wash cannot be removed or taken out of service; members with an active wash cannot be removed.
5. **No service_role in mobile** — Only `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` are used client-side. `.env` is gitignored.
6. **Truthful gamification** — Wash levels and counters derive from server-backed completed session history (`src/lib/gamification.ts`). Nothing gamified is persisted separately.
7. **Honest demo labelling** — Drying spaces are static demo data with simulated reservations; all drying surfaces carry DEMO labels.

---

## 4. Phase 6 — "Nest, quietly considered" Full App Redesign

### Visual system
- `src/constants/theme.ts`: refined `NestWorld` palette — warm paper/cream backgrounds (`#F4F0E7`), deep pine anchors (`#123D30`, `#0B2A20`), sage/mint status cues, restrained gold/coral/sky accents, ink/muted/faint text hierarchy, thin borders and compact radii.
- `src/components/ui/NestWorld.tsx`: rewritten pure React Native primitives with no new dependencies:
  - `BrandMark`, abstract arc `DecorativeBubbles`, `WorldHeader` with `light`/`dark` variants, `StateCard` with optional `icon`, `MachinePod`/`MachinePodCard`, `CozyRoomStage`, `QuestCard`, `StatTile`, `BadgeShelf` (icon-based badges), `LevelCard`, `SectionHeader`, `DemoBanner`, `PressableScale`, `StatusPill`, `Badge`, `ProgressBar`, `LiveDot`, `NestIcon`/`Icons` via `expo-symbols`.
  - Removed heavy shadows, dark hero gradients, bubble gimmicks, and emoji UI in favour of icons and thin-bordered light cards.
- `src/components/ui/FormField.tsx`: refined inputs and primary button (softer focus border, compact radius, no elevation).

### Screens
- **Resident Home, Laundry Room, Machine Detail, Active Session, Drying, Profile, History**: all moved to light editorial headers and warm-paper cards with pine accents, icon-based cycle/stage/settings rows, preserved real-time availability, photo hotspots, filters, timers, explicit "Mark as Complete", truthful gamification, and DEMO-only drying labels.
- **Owner Console (`/owner`) — management only**: light dashboard hero/pulse card and icon metrics, plus restyled Residents & Invites, Machines (any inventory count), Wash Activity, and Owner Profile. Role guards, force-complete, invite/member controls, and machine-safety invariants unchanged.
- **Auth + onboarding**: light branded login card with `BrandMark`, refined onboarding buttons, icon-based notifications/laundry illustrations; demo drying preview retained.
- **Legacy Owner Tools / Manage Machines**: brought onto the light header/background treatment with emoji removed while preserving server-backed behavior.
- **Tab chrome**: native and web resident/owner tab bars stripped of heavy shadows and emoji, active mint pill retained.

### Screens
- **Home (`src/app/(tabs)/index.tsx`)**: forest hero with greeting, live sync indicator, machine pod preview, level card from real history, availability counters, active session card, quick actions (Laundry, My Session, History, Owner Tools or Drying with DEMO chip), pod-grid laundry preview, server-backed Recent Activity with monthly property wash label, footer disclaimer. Removed the misleading "Open 24/7" / unused scan-QR affordances; notification row honestly says not connected.
- **Laundry Room (`src/app/(tabs)/laundry/index.tsx`)**: WorldHeader, glass summary card, interactive illustration hotspots (M1–M3) on `laundry-room.jpg`, legend/annex notice for machines beyond 3 slots, filter chips, 2-column `MachinePodCard` grid, empty/loading/error states.
- **Machine Detail (`src/app/(tabs)/laundry/machine.tsx`)**: animated pod stage, status banners, live wall-clock remaining time/end time, cycle selector, start-wash confirmation alert, location/maintenance/physical-machine disclaimers, complete-session shortcut. Availability is never inferred from physical machine state.
- **Active Session (`src/app/(tabs)/session/index.tsx`)**: mission-control dial, live progress, stage tracker, session detail grid, "cycle complete — collect clothes" banner, explicit Mark as Complete confirmation (calls `complete_wash_session`). Timer expiry never frees the machine.
- **Drying Spaces (`src/app/(tabs)/drying/index.tsx`)**: restyled clothesline preview with `WorldHeader` DEMO chip, `DemoBanner`, demo legend, rope rows, spot grid, and bottom sheet with "Simulate Reservation" only. Copy clearly states drying is not connected to a backend yet.
- **Profile (`src/app/(tabs)/profile/index.tsx`)**: forest hero with avatar/role/property/room, `LevelCard` from real history, real server-backed stats (this month, property sessions, your washes), active session shortcut, grouped settings, Owner Tools for owners/admins, property switcher, logout with confirmation, honest notifications/appearance rows, and footer clarifying real vs demo.
- **Usage History (`src/app/(tabs)/profile/history.tsx`)**: theme-aligned dedicated history screen backed by `useSessionHistory` with retry, empty state, and duration/time cards.
- **Owner Tools / Manage Machines**: restyled headers + palette while preserving all server-backed invite/member/session/inventory behavior.
- **Auth screens + onboarding**: Nest palette updates, branded login card, removed dead QR placeholder from Join PG, onboarding copy updated to avoid promising push notifications and to mark drying as demo preview.
- **Tab chrome**: native and web tab bars restyled with Nest icons and active mint pill.
- **Branding assets**: replaced default Expo icons/splash/adaptive/favicon with Nest-branded forest + washer-pod artwork; `app.json` iOS icon now points to `./assets/images/icon.png` and splash image width is 140.

---

## 5. Setup & Run

```bash
# 1. Configure environment (never commit .env)
#    EXPO_PUBLIC_SUPABASE_URL=...
#    EXPO_PUBLIC_SUPABASE_ANON_KEY=...

# 2. Apply all migrations in supabase/migrations/ in order via Supabase SQL Editor
#    (Phases 2–4 migrations are required for auth/RLS/membership/data/RPCs/Realtime/admin tools)

# 3. Install and run
npm install
npx expo start --lan
```

Default new-property inventory: **two washing machines**. Owners/admins can add, edit, remove, or set out-of-service machines from Manage Machines; inventory supports 0, 1, 2, 3, 6, 8, 10+ machines.

---

## 6. Verification Results (Phase 6 redesign, January 2, 2027)

| Command | Exit Code | Result | Notes |
| :--- | :---: | :---: | :--- |
| `npx tsc --noEmit` | `0` | Passed | 0 TypeScript errors |
| `npx expo lint` | `0` | Passed | 0 errors, 0 warnings |
| `npx expo-doctor` | `0` | Passed | 20/20 checks passed |
| `npx expo export --platform web` | `0` | Passed | Web bundle exported successfully |

### Not yet verified (requires manual testing)
- Live Supabase auth flows with real accounts (`owner@nestlaundry.app` / `resident@nestlaundry.app` test accounts were created; sign-in flow not yet manually verified by the assistant).
- Applying Phases 2–4 migrations in the user's Supabase project and verifying multi-device Realtime, invite codes, role changes, member removal guards, and owner force-complete.
- Physical-device (iOS/Android) visual testing across small/large screens and inventories of 0, 2, 3, 6, 8, 10+ machines.
- Native splash/icon rendering after a fresh dev/EAS build.
- Push notifications are not implemented; drying spaces remain demo-only until a dedicated backend phase.

---

## 7. Next Phases (Candidates)

1. **Phase 6A — Drying spaces backend**: schema, RLS/RPCs, Realtime, and replacing `DRYING_SPACES` demo data while preserving demo fallback if unconfigured.
2. **Phase 6B — Wash-completion push notifications**: `expo-notifications`, device tokens, server-side scheduling/triggering when a session's timer completes (still never auto-releasing the machine).
3. **Production hardening**: EAS build profiles, store assets/screenshots, privacy policy, error monitoring, and optional deep-link / QR join flow.
