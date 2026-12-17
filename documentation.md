# GoodMovies — Current State Documentation

_Snapshot as of commit `2a098c5` (December 2026). This describes what the code
actually does today; where the README differs, this document is the more
up-to-date reference._

---

## 1. What the app is

GoodMovies is a web app for browsing a curated movie/series catalogue that lives
in a Google Sheet, with a members area for proposing titles, reporting problems,
tracking what you've watched, and recommending movies to private groups.

- **Anyone** can browse, filter, search and open movie detail pages.
- **Signed-in, approved members** can propose titles, report movies, mark movies
  watched, create groups and recommend movies to those groups.
- **Admins** approve new sign-ups and review proposals and reports.

## 2. Tech stack

| Layer | Choice |
|---|---|
| Framework | Next.js 14.2 (App Router), React 18, TypeScript |
| Styling | Tailwind CSS 3 (light + dark via `dark:` classes, `brand` colour in `tailwind.config.ts`) |
| Auth + DB | Supabase (`@supabase/ssr`, `@supabase/supabase-js`) — Auth + Postgres with Row-Level Security |
| Movie data | Google Apps Script web app (`Json.gs`) serving the "Movie Data" sheet as JSON — **read-only** |

No test suite. Scripts: `dev`, `build`, `start`, `lint`, `typecheck`.

## 3. Architecture

```
Google Sheet ──▶ Apps Script JSON (MOVIES_JSON_URL) ──▶ lib/movies.ts (server fetch, 5-min revalidate)
                                                              │
                                                              ▼
                                                   Gallery / movie pages
                                                              ▲
Supabase Auth + Postgres (RLS) ◀── browser & server Supabase clients ── members features
```

- The movie list is fetched server-side in `lib/movies.ts` (`getMovies`), cached
  by Next.js with `revalidate: 300`, sorted newest-first by `ID`. If the URL is
  missing or the fetch fails it returns `[]`, and the home page shows an
  "Almost there" setup notice.
- Movies are referenced from Supabase rows by the sheet's numeric `ID`
  (`movie_id bigint`), usually alongside a denormalised `movie_title`.
- Filtering, sorting and search happen entirely client-side in `Gallery.tsx`
  over the full movie list.
- Most member data access is done directly from the browser with the anon key;
  security is enforced by RLS policies in Postgres, not by API routes.

### Environment variables (`.env.example`)

| Variable | Purpose |
|---|---|
| `MOVIES_JSON_URL` | Apps Script `/exec` URL for the movie JSON |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL (trailing slashes trimmed in `lib/supabase/config.ts`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key |
| `NEXT_PUBLIC_SITE_URL` | Site base URL (for auth redirects) |

If Supabase isn't configured, the app degrades gracefully: middleware lets
everything through and member UI is hidden.

## 4. Directory layout

```
app/
  layout.tsx              Header nav (Recommends / Groups / Requests / Propose / Review), auth button, footer
  page.tsx                Public gallery ("Browse all movies")
  movie/[id]/page.tsx     Movie detail + member actions
  login/page.tsx          Email + password sign-in / sign-up
  auth/callback/route.ts  Supabase code exchange (OAuth / magic-link callback)
  shared/page.tsx         "Recommends" feed
  requests/page.tsx       The user's request list
  groups/page.tsx         Group management
  dashboard/page.tsx      Redirects to /shared (legacy hub)
  dashboard/propose/      Propose a title
  dashboard/recommend/    Standalone recommend form (?movie=&title=)
  dashboard/report/       Standalone report form (?movie=&title=)
  admin/page.tsx          Admin review queue
components/               UI components (see §7)
lib/
  movies.ts               Fetch movies + compute filter facets
  types.ts                Movie, Filters, Supabase row types, constants
  user.ts                 displayName() from user metadata
  supabase/{client,server,middleware,config}.ts
middleware.ts             Session refresh + auth guard
supabase/migrations/      0001–0008 SQL migrations (run in order)
```

## 5. Movie data model (from the sheet)

Defined in `lib/types.ts` as `Movie`:

`ID`, `Title`, `Year`, `Type`, `Status` (e.g. "Available"), `Subtitled`,
`Origin`, `Season_Info`, `Cast`, `IMDb`, `RT_Critics`, `RT_Audience`,
`Runtime_Min`, `Runtime`, `Genres[]`, `Primary_Genre`, `Edited`, `Synopsis`
(falls back to the legacy `COMMENTS` header), `Poster` (full image URL, sourced
via TMDb).

The JSON may be either a bare array or `{ generatedAt, count, total, movies }`.

## 6. Features

### 6.1 Public gallery (`/`)
- Cards (default) or list view, toggled by icons.
- Paginated client-side: 60 at a time with a **Load more** button.
- **Search** with a scope selector: any / title / synopsis / actors.
- **Filters** (slide-in drawer, `FilterPanel` + `DualRange`):
  type, genres (must match all selected), year range, IMDb range,
  RT critics range, RT audience range, available-only, subtitled-only.
- **Sort** by date added (default, desc), title, year, IMDb, duration,
  RT critics, RT audience — ascending or descending.
- Movie count display; for approved members, a **watched filter** toggle
  (all / watched / unwatched) and watched ticks on cards.
- Filters, view mode and number of visible items persist in `sessionStorage`
  (`goodmovies.gallery.v1`) so returning from a movie page restores the list.

### 6.2 Movie detail (`/movie/[id]`)
- Poster with animated lightbox zoom (`PosterZoom`), metadata line (year · type ·
  runtime · **movie ID** · origin), status pill,
  IMDb and RT badges, genres, cast, synopsis.
- Actions (`MovieActions`), depending on who's looking:
  - signed out → "Sign in to…" prompt;
  - signed in but unapproved → "awaiting approval" notice;
  - approved → **Recommend**, **Request / ✓ Requested**, **Mark as watched / ✓ Watched**, **Report**,
    each opening a modal. The watched modal takes an optional date and comment
    and supports **Unmark**.

### 6.3 Authentication (`/login`)
- **Email + password** via `signInWithPassword` / `signUp`. Sign-up also
  collects username, first name and last name (stored in user metadata).
- If email confirmation is on in Supabase, the user is told to turn it off to
  sign in instantly.
- **Google sign-in button is present but disabled.**
- `auth/callback` still exists for code exchange (defaults to `/dashboard`
  → `/shared`), but the current login form doesn't use magic links.
- `middleware.ts` refreshes the session on every request and redirects
  anonymous users away from `/dashboard`, `/groups`, `/admin`, `/shared` to
  `/login?next=…`. `/requests` is protected the same way.

### 6.4 Approval gate
- New profiles start with `approved = false`. Admins are always treated as approved.
- UI: `MemberGate` wraps the propose, recommend, report, groups and shared
  pages and shows an "Awaiting approval" notice to unapproved users.
- DB: inserts into `proposals`, `reports`, `recommendations`, `groups` and
  inserts/updates of `watched` all require `public.is_approved()` in their RLS
  policies.

### 6.5 Groups (`/groups`)
- A user can own up to **5 groups** (enforced in the UI and by a DB trigger).
- Owners invite members **by email**; an invitee sees the group as soon as they
  sign in with that address (matching is on the JWT email).
- Owners can delete groups and remove members; members can leave a group.
- Each group stores `owner_name` so members can see who created it.

### 6.6 Recommendations (`/shared`, labelled "Recommends")
- Recommend a movie with a **1–10 rating** and an optional reason, to one of the
  groups **you own** (RLS only allows recommending into your own groups).
- Feed shows recommendations shared with you and by you, with group name and
  recommender name.
- Only the group owner can delete a recommendation.
- **Unread badge** (`SharedBadge`) on the nav item counts recommendations from
  others newer than `profiles.shared_last_seen`; visiting `/shared` resets it.

### 6.7 Requests (`/requests`)
- Members build a personal list of catalogue movies they want to request. The
  **Request** button sits next to **Recommend** on the movie page and opens a
  modal: add the movie with an optional note, update the note, or remove it.
  The button reads **✓ Requested** when the movie is already on the list.
- `/requests` lists the user's own requests (title, **movie ID**, note, date) with **Remove**;
  requests an admin has fulfilled show a **✓ Fulfilled** badge.
- Admins see every member's list in the review queue (§6.9).
- One row per user per movie; adding needs approval, like other member writes.
- Each request has a status, `requested` or `fulfilled`. Only admins can change it: a
  trigger (`guard_request_status`) ignores status changes made by anyone else.

### 6.8 Proposals and reports
- **Propose** (`/dashboard/propose`): title + IMDb URL, saved as `pending`.
- **Report**: movie + reason, saved as `open`. Usually opened as a modal from
  the movie page; also available as a standalone page.
- Submitters' usernames are stored on the row (`proposer_name`, `reporter_name`)
  for the admin queue. Users can only read their own proposals/reports.
- Nothing is written back to the sheet: curators act on proposals manually.

### 6.9 Admin review (`/admin`, nav item "Review")
- Visible only when `profiles.is_admin = true` (checked server-side; non-admins
  see instructions on how admin access is granted).
- `AdminQueue` is split into **tabs**. Each tab shows a count of items awaiting
  action, and the last tab used is remembered for the browser tab (`sessionStorage`):
  1. **Sign-ups**: pending users (username, email, join date) with **Approve**, plus a
     collapsible list of approved members with **Revoke**.
  2. **Proposed**: Approve / Reject / Reset (to pending) / **Remove** (deletes, after a confirmation).
  3. **Requested**: the header shows how many members have requests, the total movies and
     how many are open. Lists are grouped by member, each showing its open count and a
     **Mark all fulfilled** button. Member cards start collapsed and can be expanded (individually,
     or with Expand all / Collapse all). Each movie shows ID, title, note and date, with
     **Mark fulfilled** (or **Undo**) and **Remove** (after a confirmation). Fulfilled
     items are struck through.
  4. **Reported**: Mark reviewed / Dismiss / **Remove** (after a confirmation).
- Admins are granted by SQL only:
  `update public.profiles set is_admin = true where id = (select id from auth.users where email = '…');`

## 7. Components

| Component | Role |
|---|---|
| `Gallery` | Client-side filter/sort/search/paginate, view toggle, watched set, session persistence |
| `FilterPanel`, `DualRange` | Filter drawer and two-handle range slider |
| `MovieCard`, `MovieListItem` | Gallery item renderers (cards / list) |
| `PosterZoom` | FLIP-animated poster lightbox |
| `MovieActions` | Recommend / watched / report buttons and modals on the detail page |
| `RecommendForm`, `ReportForm`, `ProposeForm`, `RequestForm` | Member write forms |
| `RequestsList` | The user's request list |
| `RecommendationsFeed` | The Recommends feed |
| `GroupsManager` | Create/delete groups, invite/remove members, leave groups |
| `SharedBadge` | Unread recommendations counter |
| `MemberGate` | Server component enforcing the approval gate in the UI |
| `AdminQueue` | Admin sign-up / proposal / report review |
| `AuthButton` | Sign in / sign out in the header |
| `TrashButton` | Icon-only delete button used for every "Remove" action (tooltip names what it removes) |

## 8. Database (Supabase)

Run `supabase/migrations/0001` → `0011` in order in the SQL editor. All are
idempotent.

### Tables

| Table | Key columns | RLS summary |
|---|---|---|
| `profiles` | `id`, `username`, `display_name`, `email`, `is_admin`, `approved`, `shared_last_seen` | self read/insert/update; admins read + update all |
| `groups` | `owner_id`, `name`, `owner_name` | read: owner or member; insert: owner + approved; update/delete: owner. Max 5 per owner (trigger) |
| `group_members` | `group_id`, `member_email`, `member_id`, `status` (`invited`/`active`) | owner manages; invitee reads own row and can delete it (leave) |
| `proposals` | `title`, `imdb_url`, `status` (`pending`/`approved`/`rejected`), `proposer_name` | insert: self + approved; read: self or admin; update/delete: admin |
| `reports` | `movie_id`, `movie_title`, `reason`, `status` (`open`/`reviewed`/`dismissed`), `reporter_name` | insert: self + approved; read: self or admin; update/delete: admin |
| `recommendations` | `group_id`, `movie_id`, `movie_title`, `rating` 1–10, `reason`, `recommender_name` | insert: self, own group, approved; read: group owner or member; delete: group owner |
| `watched` | `user_id`, `movie_id`, `watched_on`, `comments` (unique per user+movie) | own rows only; writes require approval |
| `requests` | `user_id`, `requester_name`, `movie_id`, `movie_title`, `note`, `status` (`requested`/`fulfilled`) (unique per user+movie) | read: own or admin; insert/update: own + approved; update status: admin only; delete: own or admin |

### Functions and triggers
- `handle_new_user()` (trigger on `auth.users` insert): creates the profile, with
  username from metadata or the email's local part, display name from
  `full_name`, and the email.
- `enforce_group_limit()`: max 5 groups per owner.
- `guard_request_status()`: keeps a request's status unchanged unless an admin changes it.
- `is_group_owner(gid)`, `is_group_member(gid)`, `is_admin()`, `is_approved()`:
  `SECURITY DEFINER` helpers used by policies (they avoid recursive RLS between
  `groups` and `group_members`).

### Migration history
| # | Change |
|---|---|
| 0001 | Initial schema: profiles, groups, members, proposals, reports, recommendations + RLS |
| 0002 | `recommendations.recommender_name` |
| 0003 | Usernames, `is_admin`, `groups.owner_name`, admin policies, group-owner-only rec deletion, members can leave |
| 0004 | `proposer_name` / `reporter_name`, `profiles.shared_last_seen` |
| 0005 | `watched` table |
| 0006 | `profiles.approved`, `is_approved()`, approval required for writes, admin access to profiles |
| 0007 | `profiles.email` (so admins can see it) |
| 0008 | Approval required to mark watched |
| 0009 | `requests` table (member request lists) |
| 0010 | Request `status` + admin-only status trigger; admins can delete requests and proposals |
| 0011 | Admins can delete reports |

## 9. Known gaps and quirks

- **README is out of date.** It describes magic-link + Google auth (the UI now
  uses email/password and Google is disabled), lists only migrations 0001–0002
  in setup, and omits usernames, admins, approval and watched.
- `computeFacets` derives `origins`, but there is no Origin filter in the UI.
- `group_members.member_id` / `status` exist, but membership is resolved by
  email; nothing appears to promote `invited` → `active`.
- Admins have blanket `update` on `profiles`, so in principle an admin could
  also change other users' `is_admin` through the API.
- `/dashboard/recommend` and `/dashboard/report` still exist as standalone pages
  even though the main flow now uses modals on the movie page.
- No automated tests.
