---
phase: 10
wave: 1
requirements:
  - OFF-01
  - OFF-02
  - OFF-03
  - OFF-04
  - OFF-05
  - OFF-06
  - SEC-01
  - SEC-03
  - SEC-05
  - UX-01
  - UX-02
  - UX-03
  - UX-04
  - UX-05
---

# Phase 10: Official Reporting Gateway & 1930 Route — Execution Plan (Revised)

## 1. Plan Overview
- **Phase**: 10 — Official Reporting Gateway & 1930 Route
- **Milestone**: Milestone 3 (Slice 3 - Financial Traps & Official Gateway)
- **Requirements Covered**: `OFF-01`, `OFF-02`, `OFF-03`, `OFF-04`, `OFF-05`, `OFF-06`, `SEC-01`, `SEC-03`, `SEC-05`, `UX-01`, `UX-02`, `UX-03`, `UX-04`, `UX-05`
- **Estimated Plan Slices**: 6 Core Tasks
- **Verification Gates**: Strict TypeScript (`npm run typecheck`), ESLint (`npm run lint`), Vitest (`npx vitest run`), Next.js Production Build (`npm run build`), Python Ruff, Pytest (`python -m pytest backend/tests`).

---

## 2. Task Sequence & Deliverables

### Task 1: Context-Aware Official Channels Directory & Multi-Factor Router (`lib/official-channels.ts`, `lib/__tests__/official-channels.test.ts`)
- **Action**:
  - Implement structured TypeScript directory of verified Indian reporting authorities in `lib/official-channels.ts`:
    - National Cyber Crime Reporting Portal & 1930 (`I4C / MHA`)
    - Chakshu Sanchar Saathi (`DoT`)
    - RBI Sachet (`Reserve Bank of India`)
    - SEBI SCORES 2.0 & SEBI Market Intelligence Portal (`SEBI`)
    - Victim Bank 24x7 Fraud Desk, Bank Internal Grievance Desk, and Reserve Bank - Integrated Ombudsman Scheme, 2026 (`RBI`)
  - Implement pure, deterministic router `resolveReportingChannel(incident: FraudIncidentContext): ChannelRoutingResult`:
    - Evaluates incident type, financial loss presence, and identifier types.
    - *Financial Loss Rule*: If financial loss or unauthorized transfer occurred, 1930 / Cybercrime Portal / Bank Fraud Desk is **always** primary, regardless of elapsed time or delivery channel.
    - *Telecom Rule*: Non-loss suspicious SMS/calls route to Chakshu; loss incidents route to 1930 first with Chakshu secondary.
    - *Securities Rule*: Distinguishes registered entity disputes (SCORES 2.0) from unregistered syndicates (SEBI Market Intelligence Portal) and preserves uncertainty when registration is unknown.
    - *Banking Redressal Rule*: Demarcates immediate freeze requests from formal internal bank grievance and subsequent RBI Ombudsman escalation under RB-IOS 2026 (escalation permitted when dissatisfied with the bank's reply/resolution, including whole or partial rejection, or if no reply is received within the applicable response period — guidelines timeline or 30 days, whichever is longer; subject to prior bank complaint and 90-day filing period).
    - Returns primary channel recommendation, clear plain-language rationale, complete sequence of next action steps, and relevant alternative routes.
  - Implement comprehensive unit test suite `lib/__tests__/official-channels.test.ts`:
    - Test transfers reported at 30 minutes, 4 hours, 24 hours, and 7 days (all retain 1930 and bank fraud desk next actions).
    - Test telecom communications with and without financial loss.
    - Test registered vs unregistered vs unknown investment schemes.
    - Negative controls for malformed or ambiguous identifiers.
- **Requirements Satisfied**: `OFF-01`, `OFF-03`.

### Task 2: Rapid-Response Financial Fraud Protocol & Intercept Modal (`components/domain/rapid-response-modal.tsx`, `components/__tests__/rapid-response-modal.test.tsx`)
- **Action**:
  - Implement `RapidResponseModal` with accessible Radix Dialog (`role="alertdialog"`):
    - Replaces artificial "2-4 hour golden-hour cutoff" with universal rapid-response protocol.
    - Surfaces direct click-to-dial `tel:1930` and clear guidance to contact victim bank's 24x7 fraud desk with transaction UTR numbers.
    - Prominently displays non-guarantee disclosure: Scamfy guides users to alert CFCFRMS, but cannot guarantee that funds will be frozen or recovered (`OOS-02`).
  - Implement `RapidResponseBanner`: Persistent high-contrast urgency banner for active loss flows.
  - Author component test suite `components/__tests__/rapid-response-modal.test.tsx`:
    - Verify keyboard focus trapping, Escape dismissal, `tel:1930` link target, non-guarantee disclosure presence, and accessible screen reader naming.
- **Requirements Satisfied**: `OFF-02`, `UX-02`, `UX-03`.

### Task 3: Official Reporting Gateway Directory UI & Standalone Page (`components/domain/official-reporting-gateway.tsx`, `app/official-reporting/page.tsx`, `components/shared/site-header.tsx`, `components/shared/site-footer.tsx`, `components/__tests__/official-reporting-gateway.test.tsx`)
- **Action**:
  - Implement `OfficialReportingGateway` interactive directory component:
    - Multi-factor incident selector matching Screen 1 in UI-SPEC.
    - Dynamic highlighting of recommended primary channel with smooth animation, verified URLs, operating hours, and procedural boundaries.
    - Prominent anti-recovery-scam warning banner.
  - Implement standalone `/official-reporting` route (`app/official-reporting/page.tsx`):
    - Semantic structure with breadcrumbs, accessible headings, responsive layout.
    - Update navigation in `site-header.tsx` and `site-footer.tsx`.
  - Author component test suite `components/__tests__/official-reporting-gateway.test.tsx`.
- **Requirements Satisfied**: `OFF-01`, `OFF-03`, `UX-01`, `UX-05`.

### Task 4: Factual Complaint Payload Builder & Evidence Export (`lib/complaint-builder.ts`, `components/domain/complaint-payload-modal.tsx`, `lib/__tests__/complaint-builder.test.ts`)
- **Action**:
  - Implement `buildFactualComplaintPayload(params: ComplaintPayloadInput): ComplaintPayloadResult`:
    - Pure function formatting victim facts, financial details, suspect identifiers, and evidence inventory into standardized complaint narrative and dossier.
    - Strictly separates provenance: user statements, extracted identifiers, and regulatory notes are demarcated with distinct labels.
    - Zero unsupported legal conclusions, accusations, or claims of guilt.
  - Implement `ComplaintPayloadModal`:
    - Pre-submission preview panel.
    - Mandatory disclosure notice: *"Notice: Opening an official portal or copying text does NOT submit a report. You must paste or submit your complaint directly on the official portal."*
    - Separate action triggers:
      - "Copy Narrative to Clipboard" (with 2000ms checkmark feedback).
      - "Download Complaint Dossier (.txt)" (client-side text export).
      - "Open Official Portal (External)" (opens verified URL in new tab with `rel="noopener noreferrer"`).
  - Implement unit test suite `lib/__tests__/complaint-builder.test.ts`:
    - Verify narrative formatting, provenance demarcation, non-conflation of user vs automated facts, and sanitization of special characters.
- **Requirements Satisfied**: `OFF-04`, `UX-01`, `UX-04`.

### Task 5: Hybrid Submission Drawer & Verified Deep Links (`components/domain/reporting-handoff-drawer.tsx`, `components/__tests__/reporting-handoff-drawer.test.tsx`)
- **Action**:
  - Implement `ReportingHandoffDrawer`:
    - Accessible dockable side drawer that remains open while victim fills out government web forms.
    - Official agency details, operating hours, and verified deep link button.
    - Field-by-field copy triggers matching official portal form sections ("Suspect Account", "Transaction Ref", "Suspect Handle", "Narrative").
    - Tactile copy feedback with `aria-live="polite"` screen reader announcements.
    - Interactive copy progress checklist tracking which fields the user has copied.
    - Adheres strictly to `OOS-05` — zero fabricated government APIs; never exposes sensitive complaint data in URL query strings.
  - Author component test suite `components/__tests__/reporting-handoff-drawer.test.tsx`:
    - Test drawer docking, field copy triggers, keyboard navigation, and deep link security attributes.
- **Requirements Satisfied**: `OFF-04`, `OFF-05`, `OOS-05`.

### Task 6: Privacy-Safe Complaint Reference Tracker, Storage & API (`prisma/schema.prisma`, `app/api/official-references/route.ts`, `components/domain/complaint-reference-tracker.tsx`, `lib/storage/complaint-tracker.ts`, `lib/__tests__/official-references-route.test.ts`, `components/__tests__/complaint-reference-tracker.test.tsx`)
- **Stage 1A (Complete — Isolated DB & Safety Gate)**:
  - Provisioned isolated local PostgreSQL 17 test infrastructure (`scripts/test-db.ps1` + `docker-compose.test.yml`) bound to `127.0.0.1:55432` with `scamfy_integration_test` and restricted `scamfy_test_role`.
  - Implemented fail-closed `lib/testing/db-guard.ts` (`TEST_DATABASE_URL`, `SCAMFY_ALLOW_DESTRUCTIVE_DB_TESTS`, remote-host rejection, `current_database()`, `current_user`, `inet_server_addr()`, `scamfy_test_meta._scamfy_test_instance_sentinel`, and `WeakSet` client identity verification).
  - Separated `npm run test:unit`, `npm run test:integration`, and `npm run test:all`.
- **Stage 1B+ Mandatory Architecture Corrections (Pending Implementation Approval)**:
  - **Reference Confidentiality**: Treat complaint reference numbers as confidential user-associated data (not inherently non-PII). Regex validation alone cannot guarantee exclusion of bank account numbers, Aadhaar numbers, or UTRs; document encryption, access-control, and retention requirements before finalizing storage.
  - **Anonymous Storage (`OFF-06` Revision)**: Default anonymous mode to **in-memory storage**. Persistent browser storage requires explicit user consent, shared-device warnings, and a clear-data action. Never auto-import anonymous references into authenticated accounts. *(Requires approval to amend `OFF-06` `localStorage` wording.)*
  - **User-Reported Statuses**: Use `SUBMITTED`, `ACKNOWLEDGED`, `IN_PROGRESS`, `ACTION_REQUIRED`, `RESOLVED`, and `CLOSED` — always labeled explicitly as user-reported, never implying official verification, government integration, bank notification, fund freezing, or recovery.
  - **API Security**: Enforce atomic owner-scoped authorization, strict Zod input validation and bounded request sizes, cookie-authenticated mutation protection, deployment-appropriate rate limiting, atomic concurrency protection, explicit pagination/limits, zero sensitive request logging, `Cache-Control: no-store`, distinction between auth (`401`) and infrastructure (`503`) failures, and verified account-deletion/retention semantics.

---

## 3. Plan-Checker Verification & Quality Gates
- **GSD Plan-Checker Analysis**:
  - **Traceability**: All 6 canonical requirements (`OFF-01` through `OFF-06`) directly covered across Tasks 1–6.
  - **Review Corrections Satisfied**:
    - Correction A: Rapid response protocol with zero time cutoffs and clear non-guarantees.
    - Correction B: Context-aware multi-channel routing based on financial loss, not single identifier triggers.
    - Correction C: Re-verified banking grievance architecture distinguishing immediate freeze, cybercrime portal, bank grievance, and RBI Ombudsman.
    - Correction D: Data-minimized persistence excluding narratives from `localStorage`, with clear deletion action and server session authorization.
    - Correction E: Strict separation between drafting, previewing, downloading, copying, opening links, and submitting.
  - **Quality Gates**: All 6 canonical gates verified at every task.
