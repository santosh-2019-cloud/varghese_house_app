# Family Lists Starter Specification

Status: Starter specification for v1 implementation  
Frontend: Angular 22 standalone components and Angular Material 22  
Backend and hosting: Existing AWS Amplify Gen 3 app `varghese-house-app` in `us-east-2`

## 1. Product Goal

Family Lists gives household members a private, shared place to maintain shopping and household task lists. Each person signs in with an individual account. The application starts with one household, but every household-owned record and authorization check is scoped by `household_id` so the model can support multiple households later.

### V1 Features

- Individual email/password accounts, sign-in, email verification, and password recovery.
- Private household access controlled by backend membership policies.
- Admin-created, single-use invitation links sent manually outside the app.
- Multiple named lists per household.
- Create, edit, delete, and complete list items with name, free-form quantity, notes, and member attribution.
- Visible-screen polling for updates from other members.
- Phone-first layouts, accessible controls, and quick item entry.

### Out of Scope

- Amplify Gen 2 migration or AppSync subscriptions.
- Automated invitation-email delivery.
- Offline writes, conflict-free merging, push notifications, list sharing across households, attachments, recurring tasks, and advanced audit history.
- Production data or schema changes as part of this specification.

## 2. Architecture

- **Angular:** Angular 22, standalone components, strict TypeScript, lazy routes, reactive forms, and Angular Material 22.
- **Authentication:** Existing Amplify Gen 3 email/password authentication. Require verified email before accepting household invitations or accessing household data.
- **Data:** Existing Gen 3 managed PostgreSQL backend and Data API, accessed through the supported Gen 3 JavaScript client. SQL migrations, grants, constraints, and row-level security are the source of truth.
- **Hosting:** Existing Amplify Gen 3 hosting at `https://varghese-house-app.amplify.app`, served over HTTPS.
- **Data freshness:** Poll while a list view is visible, initially every five seconds. Refresh on window focus, pause when hidden or navigated away, and back off on repeated errors. This is periodic refresh, not push realtime.
- **Invitation delivery:** The admin creates and copies a one-time link, then sends it using an external channel. The app does not send invitation email in v1.
- **Production safety:** Develop locally, test against preview, review migrations and cost, and obtain separate explicit approval before a production deployment or production data change.

The deployed backend is Gen 3. Do not mix in Gen 2 `a.schema()` models, AppSync subscription assumptions, or Gen 2 pricing as though they describe this deployment.

## 3. Roles and Membership Rules

- **Admin:** Can manage household settings and membership, create/revoke invitations, and perform all member list/item actions.
- **Member:** Can read household data and create/update/delete lists and items. Cannot manage membership or invitations.
- The user who creates a household becomes its first admin in the same database transaction.
- An authenticated user may create a private household. No other user can discover or access it without membership.
- A user may belong to more than one household in the data model. V1 UI may present one selected household at a time.
- Every household must retain at least one admin. Admin removal/demotion must be rejected if it would leave no admin.

## 4. Screens and Acceptance Criteria

### Sign In and Password Recovery

- Provide email/password sign-in, sign-up with verification, sign-out, and password recovery/reset.
- Restore the signed-in session after reload and show a clear pending state while checking it.
- Do not expose household names, lists, or membership data before backend authorization succeeds.
- Invalid credentials, unverified email, expired session, and network errors have distinct, accessible messages.

### Invitation Acceptance

- An authenticated user can open an invitation link, verify the invited email matches their verified account, and accept once.
- Expired, revoked, already-used, wrong-email, malformed, and unknown tokens fail without creating membership.
- After acceptance, route the user to the invited household's lists.
- Use a URL fragment for the token so it is not sent in the initial HTTP request; clear it from browser history immediately after reading it.

### My Lists

- Show lists for the selected household with title, incomplete-item count, and last-updated information.
- Provide an accessible “Create list” action and an empty state for a household with no lists.
- Admin-only household/member controls are visually distinct from list actions.
- Counts are derived from authorized list-item data, not from an unprotected aggregate endpoint.

### List Details

- Show a quick-add input and submit action usable with a phone keyboard.
- Show active and completed items separately; completed items remain available for review and can be reopened.
- Each item shows name, quantity when present, notes when present, and who added it.
- Support create, edit, delete, and complete/reopen operations with confirmation for destructive deletion.
- Preserve user-entered values after recoverable errors; do not silently discard failed writes.
- List updates from another member appear within one polling interval while the screen is visible.

### Household Settings

- Show household name, current member names/emails as permitted, and roles.
- Admin can create/revoke invitations and change/remove membership subject to the last-admin invariant.
- Member sees household/member information but no membership controls.
- Invitation display reveals the raw token only at creation time; never store or display it later.

## 5. Data Model

Use UUID primary keys for application entities and `text` for user IDs because Gen 3 `auth.uid()` returns text. Store timestamps as `timestamptz` in UTC. All app tables belong in `public` and must have explicit grants, RLS, and indexes in the same migration.

| Record | Fields and constraints |
|---|---|
| `households` | `id`, `name`, `created_at`; name is trimmed and non-empty. |
| `memberships` | `id`, `household_id`, `user_id`, `role` (`admin` or `member`), `created_at`; unique `(household_id, user_id)`; FK to household and `auth."user"(id)` with deliberate delete behavior. |
| `invitations` | `id`, `household_id`, normalized `email`, `token_hash`, `role` (v1 invites `member`), `created_by`, `expires_at`, `accepted_at`, `revoked_at`, `created_at`; unique token hash; raw token is never persisted. |
| `shared_lists` | `id`, `household_id`, `title`, `created_by`, `created_at`, `updated_at`; unique `(household_id, title)`; unique `(id, household_id)` to support composite child references. |
| `list_items` | `id`, `list_id`, `household_id`, `name`, nullable free-form `quantity`, nullable `notes`, `completed`, `created_by`, `updated_by`, `created_at`, `updated_at`, nullable `completed_at`; FK `(list_id, household_id)` to `(shared_lists.id, shared_lists.household_id)`. |

Additional requirements:

- Index memberships by `(user_id, household_id)` and `(household_id, user_id)`; index lists by `(household_id, updated_at)`; index items by `(list_id, completed, created_at)` and `(household_id, updated_at)`.
- Trim and validate names/titles; set practical length limits in both UI and database. `quantity` is text to support values such as “1 gallon” or “1 dozen”.
- Set `created_by` and `updated_by` from the authenticated database context, not client-supplied values. Use database defaults/triggers and column-level grants as appropriate.
- `household_id` on an item must always match the parent list's household. Enforce this with the composite foreign key, not client validation alone.
- Updates must set `updated_at`; completion changes set/clear `completed_at`.

## 6. Authorization Contract

Backend authorization is mandatory for every table operation; Angular guards and hidden controls are usability only.

| Data | Read | Create | Update | Delete |
|---|---|---|---|---|
| Household | Current members only | Authenticated user through atomic household-creation function; creator becomes admin | Admin only | Not in v1 UI |
| Membership | The user's own membership; household admins may read the household roster | Invitation-acceptance function only | Admin-only role-management function; enforce at least one admin | Admin-only removal function, with last-admin protection |
| Invitation | Admins may list safe invitation metadata; token hashes are never returned | Household admin only | Revoke/consume functions only | No direct client delete |
| Shared list | Household members only | Household members only | Household members only; immutable household/creator fields | Household members only |
| List item | Household members only | Household members only | Household members only; immutable household/creator fields | Household members only |

Security implementation requirements:

- Enable RLS on every exposed table and grant only the needed operations to `authenticated`.
- Policies must call membership/admin checks derived from `auth.uid()`. They must not accept a caller identity supplied by the browser.
- Avoid recursive RLS by using narrowly scoped private `SECURITY DEFINER` membership helpers where necessary. Pin each helper's `search_path`, revoke default/public execution, and grant execution only to the intended role.
- Use atomic database functions for household creation, invitation creation/revocation/acceptance, and membership role changes where invariants span multiple rows.
- Invitation acceptance must lock/consume the invitation atomically, verify expiry/revocation/use state and verified email, then create the membership in the same transaction.
- The invite token is generated with browser Web Crypto, has at least 256 bits of randomness, and is sent to the backend only as a SHA-256 hash. Store expiry and normalized invited email with the hash. Establish the exact supported hash/encoding implementation before writing the migration.
- No `service_role`, AWS credentials, or privileged admin client may be shipped to the browser. The publishable key is not a security boundary; RLS is.
- Do not authorize using editable profile names, email text alone, or client-maintained household state.

## 7. Frontend Structure

Proposed standalone route structure:

- `/auth/sign-in`, `/auth/sign-up`, `/auth/recover-password`
- `/invite` for fragment-based invitation acceptance
- `/households` for the user's household selection/initial household creation
- `/households/:householdId/lists`
- `/households/:householdId/lists/:listId`
- `/households/:householdId/settings`

Proposed feature areas:

- `core/auth`: session state, auth service, signed-in guard, email verification and redirect handling.
- `core/data`: one configured Gen 3 client, typed query/write functions, centralized result/error handling, and refresh lifecycle.
- `features/households`: household selection, creation, settings, member and invitation management.
- `features/lists`: list overview, list editor, list detail, item editor, and item state.
- `shared/ui`: reusable loading, empty, error, confirmation, and form controls.

Use standalone lazy routes and Angular Material form fields, buttons, dialogs, menus, and snack bars. Use native accessible checkbox semantics with a large touch target. Avoid putting subscription/polling lifetimes in component constructors; start polling when a list view becomes active and always cancel timers/listeners on navigation or component destruction.

For browser configuration, inject only the Gen 3 backend URL and publishable key during the Amplify build. Use an Angular-compatible build-time configuration mechanism, verify both values exist in the generated bundle, and ensure the publishable key is treated as public. Never embed AWS credentials or `service_role` access.

## 8. Data Operations and Error Behavior

- My Lists: select lists scoped to the current authorized household; obtain incomplete counts from authorized item queries or a carefully RLS-safe query.
- List Details: select active and completed items for one authorized list, ordered consistently by completion state and creation time.
- Quick Add: create an item with list and household identifiers; database policies and the composite FK validate membership and ownership.
- Edit/complete: update only permitted fields; server/database sets `updated_by`, `updated_at`, and `completed_at`.
- Delete: delete one item by primary key after user confirmation; an empty RLS-filtered result is not reported as success.
- Invitation operations use dedicated database functions and return only the one-time raw token at successful creation. All other invitation reads omit the hash.
- Handle validation, permission, expired-session, network, rate-limit, and conflict errors separately. Retry safe reads with bounded backoff; do not blindly retry mutations.

## 9. Responsive and Accessibility Requirements

- Start at narrow mobile widths; no horizontal page scrolling at 320 CSS pixels.
- Provide large checkbox/toggle targets, visible focus, labels for every control, keyboard operation, and screen-reader status announcements for save/completion results.
- Quick-add remains usable when the on-screen keyboard is open; submission does not depend on tapping a tiny icon.
- Dialogs trap/restore focus correctly. Color is never the only indicator of completion or role.
- Respect reduced-motion settings and maintain readable contrast in both supported themes.

## 10. Verification and Acceptance Tests

### Angular and UI

- Angular 22 app builds and unit tests pass on the pinned Node runtime.
- Test routes, auth/session restoration, forms, item state transitions, polling start/stop, focus refresh, hidden-tab pause, and error states.
- Test responsive layouts at 320px, 375px, tablet, and desktop sizes and check keyboard/screen-reader labels.

### Backend Authorization

Use local and preview environments with distinct users: household admin A, member B, non-member C, and signed-out visitor.

- A creates household H1 and becomes its admin; B joins H1 only after accepting a valid invitation.
- A and B can read H1 lists/items and perform allowed list/item mutations.
- C and the signed-out visitor cannot read or modify H1 records, even with direct Data API requests and guessed IDs.
- A user in H1 cannot create a list item referencing an H2 list or write an H1 row with an H2 identifier.
- Only an H1 admin can create/revoke invitations, view roster data, or change/remove membership.
- Wrong-email, unverified-email, expired, revoked, malformed, and replayed invitation tokens create no membership.
- Concurrent acceptance attempts for the same token produce exactly one membership and one successful consumption.
- No action can remove/demote the final household admin.
- Verify table grants and RLS with actual client sessions; privileged SQL access is not a substitute for user-level tests. Run Gen 3 database lint and review every migration.

### Performance and Cost

- Verify list polling does not continue after route exit or while the document is hidden.
- Record expected household members, active sessions, open list screens, poll interval, list/item counts, and writes per day.
- Estimate Gen 3 database compute/BCU-hours, storage/backups, hosting builds and data transfer, auth email, logs, and polling/API load using current regional pricing. Treat Gen 2 realtime pricing separately; do not assume the Gen 3 deployment or starter usage is free.

## 11. Delivery Sequence

1. Complete Angular 20 → 21 → 22 upgrade and lock Node/TypeScript compatibility.
2. Review and approve this specification before feature implementation.
3. Implement auth/session and database migrations locally; verify RLS before UI relies on the data.
4. Implement list/item screens and polling against the local backend.
5. Run authorization, UI, accessibility, and responsive tests.
6. Deploy to preview and repeat backend authorization tests.
7. Review migration diff, cost assumptions, and production impact; request explicit approval before production deployment.

## 12. References and Known Constraints

- [Angular version compatibility](https://angular.dev/reference/versions)
- [Angular update guide](https://angular.dev/update-guide)
- [AWS Amplify pricing](https://aws.amazon.com/amplify/pricing/)
- Amplify Gen 3 backend: managed PostgreSQL, Data API, auth, migrations, and RLS; managed realtime subscriptions and scheduled jobs are not available in this backend, so this specification uses polling.
- Auth emails are for account authentication. V1 household invitations are manually shared links; automated invitation delivery requires a separately designed email service and cost/security review.
