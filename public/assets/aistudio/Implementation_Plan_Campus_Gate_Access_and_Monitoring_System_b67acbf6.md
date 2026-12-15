# Implementation Plan: Campus Gate Access and Monitoring System

*Vue 3 + Laravel + MySQL, styled after the PinnaCle LMS interface*

## 1. Scope and assumptions

- **Project:** a web-based campus gate entry and exit system with multi-factor authentication (barcode, QR, RFID, and face) plus real-time monitoring.
- **Frontend:** Vue 3 single-page app (its own project). **Backend:** Laravel REST API. **Database:** MySQL 8.
- **Look and feel:** follows the University of Cabuyao PinnaCle LMS (dark theme, green accents, left sidebar, top bar), so the system feels like part of the same campus ecosystem.
- **Users:** Admin, Guard, Registrar/Staff, Student/Faculty (self-service), Visitor.
- **Hardware assumptions:** USB barcode and RFID readers that behave like keyboards, one webcam per gate, and an optional relay controller (Arduino or ESP32) that opens the gate. For the thesis demo the gate signal can be simulated on screen.

## 2. Tech stack

| Layer | Tools | Purpose |
| --- | --- | --- |
| Frontend | Vue 3 (Composition API, TypeScript), Vite, Vue Router, Pinia | App, routing, state |
| UI | Tailwind CSS driven by CSS variables, Axios, vue-chartjs | Styling, API calls, charts |
| Camera and scanning | @vladmandic/face-api (embeddings in the browser), @zxing/browser (QR and barcode from webcam) | Face capture, QR fallback |
| Realtime (client) | Laravel Echo + pusher-js | Live monitor updates |
| Backend | PHP 8.3+, current stable Laravel, Sanctum | API and authentication |
| Backend packages | spatie/laravel-permission, spatie/laravel-activitylog, Laravel Reverb, simplesoftwareio/simple-qrcode, maatwebsite/excel, barryvdh/laravel-dompdf | Roles, audit trail, WebSockets, visitor QR, exports |
| Database | MySQL 8, InnoDB, utf8mb4 | Storage |
| Quality | Pest (backend tests), Vitest (frontend), Postman or Bruno | Testing |
| Local dev | Laravel Herd or Laragon, Git and GitHub | Environment |

## 3. Design analysis from the PinnaCle screenshots

### 3.1 Structure of the two screens

**Login page (split screen)**

- Left half: campus building photo with a green gradient overlay and floating particle dots.
- Right half: dark panel with the university logo, the product logo, an outlined pill label (STUDENT LOGIN), a short instruction line, two dark input fields, a small blue help link aligned right, a pill LOGIN button with letter-spaced uppercase text, and a theme toggle icon (half circle) beside it.

**Dashboard (app shell)**

- **Top bar:** product logo at left, then `ID | FULL NAME` in green uppercase, and four icons at right (menu, theme toggle, notifications bell, profile).
- **Left sidebar (dark green):** university logo, a highlighted info block (semester and academic year), navigation links with green icons, then a list of the user's classes at the bottom.
- **Main column:** hero welcome banner (green gradient over the campus photo) with a white pill button, then a section header with an icon (Announcements), then bordered cards.
- **Right rail:** a date card with a big year on a green gradient, and a weather card with small label and value rows.

### 3.2 Colour palette

These hex values are visual estimates from the screenshots. Confirm them with an eyedropper on the original screens. Everything lives in one token file, so changing a value is a one-line edit.

| Token | Hex (approx.) | Used for |
| --- | --- | --- |
| `--bg` | #1A1B1E | Page background, login right panel |
| `--surface` | #212226 | Top bar, cards |
| `--surface-2` | #26282C | Inputs, hover rows |
| `--border` | #34363B | Card and input borders |
| `--sidebar` | #052E1A | Left sidebar |
| `--brand-900` | #04301F | Gradient end, pill label background |
| `--brand-600` | #0B8A57 | Gradient start (hero, date card) |
| `--brand-500` | #1B8A55 | Primary buttons, active states |
| `--brand-300` | #5FC796 | Section headers, nav icons, name text |
| `--text` | #FFFFFF | Primary text |
| `--text-muted` | #A9ADB3 | Labels, secondary text |
| `--link` | #4F8FF7 | Help links |
| `--success` | #22C55E | Access granted |
| `--warning` | #F5A524 | Retry, expiring pass |
| `--danger` | #E5484D | Access denied, alerts |

The last three are not in the screenshots. They are added because a gate system needs clear granted, retry, and denied states.

### 3.3 Typography, shape, and icons

- **Font:** a friendly geometric sans (Nunito Sans or Poppins both match the look). Headings semi-bold, body regular.
- **Login button and pill labels:** uppercase with wide letter spacing.
- **Radius:** cards 10 to 12px, inputs 8px, buttons and labels fully rounded (pill).
- **Cards:** flat dark surface with a 1px border, no heavy shadows.
- **Icons:** solid green icons beside nav items and section headers. Font Awesome or Tabler both work.
- **Layout sizes:** top bar about 62px tall, sidebar about 250px wide, right rail about 320px wide.
- **Theme:** dark by default with a light mode toggle (the half-circle icon). The sidebar stays dark green in both modes.

### 3.4 Design tokens (starter file)

```css
/* src/assets/styles/tokens.css */
:root[data-theme='dark'] {
  --bg: #1a1b1e;
  --surface: #212226;
  --surface-2: #26282c;
  --border: #34363b;
  --sidebar: #052e1a;
  --brand-900: #04301f;
  --brand-600: #0b8a57;
  --brand-500: #1b8a55;
  --brand-300: #5fc796;
  --text: #ffffff;
  --text-muted: #a9adb3;
  --link: #4f8ff7;
  --success: #22c55e;
  --warning: #f5a524;
  --danger: #e5484d;
  --radius-card: 12px;
  --radius-input: 8px;
}

:root[data-theme='light'] {
  --bg: #f3f6f4;
  --surface: #ffffff;
  --surface-2: #eef2ef;
  --border: #d9e0db;
  --text: #14201a;
  --text-muted: #5b6a62;
  /* sidebar and brand colours stay the same */
}
```

### 3.5 Mapping PinnaCle elements to this system

| PinnaCle element | Our equivalent |
| --- | --- |
| Top bar: `2302510 \| NAME` | `Staff ID \| NAME (role)` |
| Menu, theme, bell, profile icons | Same; the bell shows the open-alert count |
| Sidebar logo and "Learning Management System" | Logo and "Gate Access and Monitoring System" |
| Semester and A.Y. block | Campus status block: today's date and "Inside campus: N" |
| Nav: Homepage, Pending Tasks, Schedule, Calendar, References | Dashboard, Live Monitor, Entry Logs, Users, Visitors, Alerts, Reports, Gates, Audit Log, Settings |
| Class list at sidebar bottom | Gate list with an online or offline dot (Main Gate, Back Gate) |
| Hero banner with "What's new?" | Welcome banner with "View today's alerts" |
| Announcements section | Announcements from admin and recent activity |
| Date card | Date and live clock card |
| Weather card | Gate status card (gates online, last heartbeat, scans per hour) |

### 3.6 Menu by role

| Role | Menu items |
| --- | --- |
| Admin | Everything |
| Guard | Dashboard, Live Monitor, Visitors, Alerts (with manual override) |
| Registrar/Staff | Users, Credentials, Face Enrollment, Reports |
| Student/Faculty | My Access (own QR, own logs, privacy consent) |

## 4. Screens and wireframes

### 4.1 Login (split screen)

```text
+-----------------------------+-------------------------------+
|                             |   [University logo]           |
|   Campus photo              |   [System logo]               |
|   + green gradient          |   ( STAFF LOGIN )             |
|   + particle dots           |   Login using your account.   |
|                             |   [ ID Number              ]  |
|                             |   [ Password              ]   |
|                             |             Having problem?   |
|                             |   ( L O G I N )          (o)  |
+-----------------------------+-------------------------------+
```

### 4.2 App shell and dashboard (Admin and Guard)

```text
+---------+------------------------------------------------------+
| [logo]  | 1234567 | JUAN D. CRUZ (Guard)     [menu][theme][bell][me] |
+---------+--------------------------------------+---------------+
| Gate    |  Welcome banner (gradient)           |  Date card    |
| System  |  [ View today's alerts ]             |  Tuesday      |
|         +--------------------------------------+---------------+
| Today   |  [Inside] [Entries] [Denied] [Alerts]|  Gate status  |
| Inside: |   stat cards                         |  Main  online |
| 1,248   +--------------------------------------+  Back  online |
|         |  Entries per hour (chart)            |               |
| Dashboard                                      |               |
| Live Monitor  +--------------------------------+               |
| Entry Logs    |  Live feed: time, name, gate,  |               |
| Users         |  method, result                |               |
| Visitors      +--------------------------------+               |
| Alerts  ...                                                    |
| - Main Gate (on)                                               |
| - Back Gate (on)                                               |
+---------+------------------------------------------------------+
```

### 4.3 Gate terminal (full screen kiosk, no sidebar)

```text
+----------------------------------------------------------------+
| [logo]  MAIN GATE - ENTRY                 10:42:31 AM   (online) |
+----------------------------------------------------------------+
|                                                                |
|        STATE 1: Waiting       STATE 2: Face check              |
|   +----------------------+   +----------------------+          |
|   |  Tap ID, scan        |   |  [ live camera ]     |          |
|   |  barcode or QR       |   |  Juan D. Cruz        |          |
|   +----------------------+   |  BSCS - 4th year     |          |
|                              |  Look at the camera  |          |
|                              +----------------------+          |
|   STATE 3: GRANTED (green)    STATE 4: DENIED (red) + reason   |
+----------------------------------------------------------------+
```

The terminal uses `--success`, `--warning`, and `--danger` as full-panel feedback colours so a guard can read the result from a distance.

### 4.4 Other pages

- **Live Monitor:** a wide table that prepends new rows over WebSocket, with filters for gate, direction, and result. Denied rows are tinted red.
- **Entry Logs:** a filterable table (date range, gate, user type, result) with CSV and PDF export.
- **Users and Enrollment:** a user list, then a detail page with tabs for Profile, Credentials, and Face Samples. The face tab shows a consent checkbox, a live camera, and a 3 to 5 sample capture flow.
- **Visitors:** a pre-registration form (name, host, purpose, validity) that generates a QR pass to print or send.
- **Alerts:** a list with severity badges, a resolve action, and a note field.
- **Reports:** daily attendance, peak hours, visitor summary, and denial reasons.
- **My Access (Student/Faculty):** own QR code, own recent entries, privacy consent, and a request to re-enrol the face.

## 5. Architecture and access flow

```text
[Vue SPA]  --HTTPS-->  [Laravel API]  --> [MySQL]
   |                       |
   |<--WebSocket (Reverb)--+   live monitor updates
   |
[Gate terminal page: scanner + webcam]
```

The gate terminal is a route of the same Vue app (`/terminal/:gateId`) that uses a different layout and a device token instead of a user login.

### Entry flow (two steps)

1. **Scan:** the terminal sends the credential to `POST /api/terminal/scan`. The server checks the credential and returns a short-lived `attempt_token` plus the person's display name.
2. **Verify:** the terminal captures a face, computes the embedding in the browser, and sends it to `POST /api/terminal/verify` with the token. The server runs the full decision and returns `GRANTED`, `DENIED`, or `RETRY`.

### Decision order in `AccessDecisionService`

1. Attempt token valid and not expired.
2. Credential exists, is active, and is not expired.
3. Person status is active (visitor is inside the validity window).
4. Access rule allows this user type at this day and time.
5. Anti-passback: IN requires `is_inside = false`, OUT requires `is_inside = true`.
6. Face match through `FaceMatchService` (required for students, faculty, and staff; configurable for visitors).
7. In one DB transaction: write `access_logs`, update `presence`, raise an alert if needed, then broadcast `AccessLogged`.

### Face matching service (1:1 verification)

```php
class FaceMatchService
{
    public function verify(User $user, array $probe): array
    {
        $strict = (float) Setting::get('face.strict', 0.45);
        $loose  = (float) Setting::get('face.loose', 0.60);

        $best = $user->faceProfiles
            ->map(fn ($p) => $this->distance($probe, $p->embedding))
            ->min();

        $result = $best <= $strict ? 'MATCH' : ($best <= $loose ? 'RETRY' : 'NO_MATCH');

        return ['result' => $result, 'score' => round($best, 4)];
    }

    private function distance(array $a, array $b): float
    {
        $sum = 0.0;
        foreach ($a as $i => $v) {
            $sum += ($v - $b[$i]) ** 2;
        }
        return sqrt($sum);
    }
}
```

The `embedding` column uses Laravel's `encrypted:array` cast. The two thresholds are placeholders; tune them with your own test data (see section 11).

### Scanner input on the terminal

USB barcode and RFID readers type the code quickly and end with Enter. Distinguish them from human typing by timing:

```ts
// composables/useScanner.ts
import { onMounted, onUnmounted } from 'vue'

export function useScanner(onScan: (value: string) => void) {
  let buffer = ''
  let last = 0

  const handler = (e: KeyboardEvent) => {
    const now = Date.now()
    if (now - last > 80) buffer = '' // slow typing means a human, reset
    last = now
    if (e.key === 'Enter') {
      if (buffer.length >= 4) onScan(buffer)
      buffer = ''
    } else if (e.key.length === 1) {
      buffer += e.key
    }
  }

  onMounted(() => window.addEventListener('keydown', handler))
  onUnmounted(() => window.removeEventListener('keydown', handler))
}
```

Terminal states in the Pinia store: `IDLE` to `CREDENTIAL_OK` to `VERIFYING` to `GRANTED`, `DENIED`, or `RETRY`, then back to `IDLE` after about 3 seconds.

## 6. Database design (MySQL)

```text
departments       id, code, name
users             id, student_no*, employee_no*, first_name, last_name, email*, password,
                  user_type ENUM(student,faculty,staff,guard,admin), department_id FK,
                  status ENUM(active,suspended,graduated), timestamps
credentials       id, user_id FK, type ENUM(BARCODE,RFID,QR), value, issued_at,
                  expires_at, is_active, UNIQUE(type, value)
face_profiles     id, user_id FK, embedding TEXT (encrypted JSON), model_version,
                  quality_score, created_at
privacy_consents  id, user_id FK, policy_version, consented_at, ip_address
visitors          id, full_name, contact_no, id_presented, host_user_id FK, purpose,
                  qr_token*, valid_from, valid_until, status, created_by FK
gates             id, name, location, direction_mode ENUM(IN,OUT,BOTH),
                  device_token_hash, is_active, last_seen_at
access_attempts   id, token*, gate_id FK, user_id, visitor_id, credential_type,
                  direction, expires_at, status      (links scan step to face step)
access_logs       id, subject_type ENUM(user,visitor), user_id, visitor_id, gate_id FK,
                  direction ENUM(IN,OUT), credential_type, face_score DECIMAL(5,4),
                  decision ENUM(GRANTED,DENIED,OVERRIDE), reason, override_by FK,
                  scanned_at
presence          user_id PK, is_inside BOOL, last_gate_id, last_log_id, updated_at
access_rules      id, user_type, days_mask, start_time, end_time, is_active
alerts            id, access_log_id FK, type, severity, status, resolved_by FK,
                  resolved_at
settings          key PK, value        (face thresholds, retry limit, QR expiry)
activity_log      from spatie/laravel-activitylog (audit trail)
```

`*` marks unique columns. Add indexes on `access_logs(scanned_at)`, `access_logs(user_id, scanned_at)`, and `access_logs(gate_id, scanned_at)` because reports and the live feed read these constantly.

## 7. API outline (Laravel `routes/api.php`)

| Group | Endpoint | Notes |
| --- | --- | --- |
| Auth | `POST /auth/login`, `POST /auth/logout`, `GET /me` | Sanctum SPA cookie auth for staff pages |
| Terminal | `POST /terminal/heartbeat` | Device token; updates `gates.last_seen_at` |
| Terminal | `POST /terminal/scan` | Body: credential type, value, direction. Returns `attempt_token` and display name |
| Terminal | `POST /terminal/verify` | Body: `attempt_token`, `embedding[]`, `liveness`. Returns decision |
| Terminal | `POST /terminal/override` | Guard only; requires a reason |
| Users | `GET/POST/PUT/DELETE /users` | Registrar and Admin |
| Credentials | `POST /users/{id}/credentials`, `PATCH /credentials/{id}` | Issue, deactivate, replace lost card |
| Face | `POST /users/{id}/face-profiles` | Needs a recorded consent first |
| Visitors | `GET/POST /visitors`, `GET /visitors/{id}/pass` | Pass returns QR image or PDF |
| Logs | `GET /access-logs` | Filters and pagination |
| Alerts | `GET /alerts`, `PATCH /alerts/{id}/resolve` | Guard and Admin |
| Reports | `GET /reports/daily`, `/reports/peak-hours`, `/reports/export` | CSV and PDF |
| Admin | `/gates`, `/access-rules`, `/settings`, `/audit-logs` | Admin only |
| Self-service | `GET /portal/me`, `GET /portal/my-logs` | Student and Faculty |

Authorize through spatie roles and Laravel policies. Use Form Requests for validation and API Resources for output shape.

## 8. Project structure

### Laravel (backend)

```text
app/
  Http/
    Controllers/Api/
      AuthController.php
      UserController.php  CredentialController.php  FaceProfileController.php
      VisitorController.php  AccessLogController.php  AlertController.php
      ReportController.php  GateController.php  SettingController.php
      Terminal/ScanController.php  Terminal/VerifyController.php
    Requests/            Form Request validation
    Resources/           API Resources
  Models/
  Services/
    AccessDecisionService.php
    FaceMatchService.php
    PresenceService.php
    QrTokenService.php
  Events/AccessLogged.php  Events/AlertRaised.php
  Policies/
database/ migrations/  seeders/  factories/
routes/ api.php  channels.php
tests/ Feature/  Unit/
```

### Vue (frontend)

```text
src/
  assets/styles/ tokens.css  base.css
  layouts/ AuthLayout.vue  AppLayout.vue  TerminalLayout.vue
  components/
    ui/        BaseButton  BaseCard  BaseInput  StatusBadge  DataTable  Modal
    layout/    TopBar  SideBar  RightRail
    gate/      ScanListener  FaceCamera  ResultPanel
    dashboard/ StatCard  LiveFeed  GateStatusCard
  composables/ useScanner.ts  useFaceCapture.ts  useRealtime.ts  useTheme.ts
  pages/
    auth/Login.vue
    dashboard/Home.vue    monitor/Live.vue    logs/Index.vue
    users/ (List, Detail, Enrollment)    visitors/ (List, Create)
    alerts/  reports/  gates/  settings/  audit/
    terminal/Gate.vue    portal/MyAccess.vue
  router/ index.ts (role guards)
  stores/ auth.ts  monitor.ts  terminal.ts
  services/ api.ts (Axios instance)  face.ts
  types/
```

## 9. Implementation phases

The timeline assumes about 12 weeks. Stretch or compress it to match your thesis schedule.

### Phase 0: Foundation (week 1)

- Create both repos, set up Git workflow, `.env` files, and CORS and Sanctum config.
- Add `tokens.css`, theme toggle, and fonts.
- **Done when:** Vue calls a Laravel `/api/ping` route and the dark and light themes both render.

### Phase 1: Auth, roles, and users (week 2)

- Migrations for `users`, `departments`, and roles; seeders for an admin and sample data.
- Login page matching section 4.1; app shell with top bar and sidebar; role-based menu and route guards.
- Users CRUD.
- **Done when:** each role sees only its own menu and pages.

### Phase 2: Credentials and scanning (week 3)

- `credentials` table and issue, deactivate, and replace flows.
- `useScanner` composable; `/terminal/scan` endpoint; gate device tokens and heartbeat.
- **Done when:** a barcode or RFID scan on the terminal page returns the right person, and an invalid or expired code returns a clear denial.

### Phase 3: Face enrollment and verification (weeks 4 and 5)

- Consent screen and `privacy_consents`; enrollment page with 3 to 5 samples and quality checks.
- Embeddings computed in the browser, stored encrypted; `FaceMatchService` and `/terminal/verify`.
- Basic liveness (blink or head turn), or documented as a limitation.
- **Done when:** a registered user passes face check with the scanned credential and a different person is rejected.

### Phase 4: Decision engine and rules (week 6)

- `AccessDecisionService` with the seven checks in order; `presence` and anti-passback; `access_rules`; manual override with a mandatory reason.
- Feature tests for every denial reason.
- **Done when:** the test suite proves each branch (expired, suspended, outside hours, double entry, face mismatch, override).

### Phase 5: Terminal UI (week 7)

- Full-screen terminal layout with the four states, big status colours, sound cues, and auto-reset.
- Camera permission handling and error states.
- **Done when:** a non-technical guard can run a full entry and exit without help.

### Phase 6: Monitoring and realtime (week 8)

- Reverb setup, `AccessLogged` broadcast, private channel auth.
- Dashboard stat cards, entries-per-hour chart, live feed, gate status card, and the Entry Logs table with filters.
- **Done when:** a scan at the terminal appears on the dashboard in under about 2 seconds.

### Phase 7: Visitors (week 9)

- Pre-registration form, signed QR token with expiry, printable pass, and visitor gate flow.
- **Done when:** an expired or reused visitor QR is denied.

### Phase 8: Alerts and reports (week 10)

- Alert rules (repeated failures, blacklisted card, tailgating suspicion), resolve workflow.
- Reports and CSV and PDF export; audit log page.
- **Done when:** the registrar can produce a daily attendance report in two clicks.

### Phase 9: Testing and thesis metrics (week 11)

- Run the evaluation in section 11; fix the issues found; usability test with real guards and students.

### Phase 10: Deployment and documentation (week 12)

- Deploy, write the user manual, prepare the demo script, and keep a rollback plan.

## 10. Security and privacy

- **Data Privacy Act (RA 10173):** face data is sensitive personal information. Get recorded consent, collect only what you need, set a retention period, and let users request deletion.
- **Store embeddings, not photos,** and encrypt them at rest with Laravel's encrypted cast.
- **Device tokens:** each gate has its own revocable token; the terminal route never accepts staff cookies alone.
- **Rate limiting:** throttle `/terminal/*` and `/auth/login`; lock an account after repeated failures.
- **Replay protection:** `attempt_token` expires in about 60 seconds and works once.
- **Visitor QR:** signed token with expiry; reject reuse.
- **Audit everything:** overrides, credential changes, and setting changes go to the activity log with the actor.
- **HTTPS everywhere:** browsers only allow camera access on HTTPS (or localhost), so even the campus intranet needs a certificate.
- **Privacy of the live feed:** show only what the guard needs (name, program, result), not full records.

## 11. Testing and thesis metrics

**Automated tests:** Pest feature tests for each decision branch, API authorization tests per role, Vitest for the scanner composable and stores.

**Metrics worth reporting in the thesis:**

| Metric | How to measure |
| --- | --- |
| False Accept Rate (FAR) | Impostor attempts accepted divided by all impostor attempts |
| False Reject Rate (FRR) | Genuine attempts rejected divided by all genuine attempts |
| Threshold sweep | Re-evaluate FAR and FRR across threshold values using the logged `face_score` values |
| Transaction time | Seconds from credential scan to decision, per method |
| Read success rate | Successful scans divided by total scans for barcode, QR, and RFID |
| Lighting and angle tests | Repeat face tests in bright, dim, and backlit conditions |
| Usability | SUS questionnaire answered by guards and students |
| Realtime latency | Time from decision to dashboard update |

## 12. Deployment

- Nginx, PHP-FPM, and MySQL on a school server or VPS; Vue built to static files and served from the same domain as the API (this keeps Sanctum cookie auth simple).
- Run Reverb and the queue worker under Supervisor.
- Daily MySQL backups and log rotation for `access_logs`.
- A fallback mode: if the network drops, the guard can switch the terminal to manual logging and sync later (list this as future work if you don't build it).

## 13. Risks and next steps

| Risk | Mitigation |
| --- | --- |
| Poor lighting or angle hurts face accuracy | Multiple enrollment samples, quality checks, grey-zone retry, guard override |
| Photo or screen spoofing | Liveness check, or state it clearly as a limitation |
| Camera blocked without HTTPS | Set up a certificate early (Phase 0) |
| Scope too large for the schedule | Build Phases 0 to 6 first; treat visitors and reports as stretch goals |
| Privacy objections from the panel | Show the consent flow and the encryption design early |

**Suggested next steps:** create the two repos, copy `tokens.css`, build the login page, and run the Phase 1 migrations. After that, the Laravel migrations and the Vue login and app shell are the best first pull requests.
