# Source of Truth Precedence — RehabFlow

## Document Hierarchy

| Priority | Source | Rationale |
|----------|--------|-----------|
| **P0** | Consolidated ADR (Clusters 1-4) PDF | "Authoritative technical governance record", all Accepted |
| **P1** | `04_RehabFlow_Final_Corrected_MVP_Scope.md` | "Final corrected MVP scope" — overrides broader scope |
| **P2** | `01_SYSTEM_CONTEXT.md` | "All decisions non-negotiable unless explicitly revisited" |
| **P3** | Validated files (dated 2026-03-2x) | Amended architecture, auth, RBAC, logging, meds, etc. |
| **P4** | End-to-end workflow files | Concrete workflow scenarios |
| **P5** | Auth/Authorization policy docs | "Proposed baselines" — used where no P0-P3 conflict |
| **P6** | Compliance, Operations, Security | Supporting detail |
| **P7** | Brand, Market, Future Planning | Not implementation-relevant |

## Conflict Resolutions Applied

| # | Conflict | Resolution | Governing Source |
|---|----------|------------|-----------------|
| 1 | Auth doc mentions Cognito/Entra | NextAuth.js v5 is non-negotiable for MVP | ADR-004 |
| 2 | Auth doc introduces CNA, Case Manager, etc. | MVP: 6 immutable roles only | ADR-003 |
| 3 | Rooms `capacity` but MVP = 1 per room | Column exists, default=1, UI enforces | Rooms §1.2 |
| 4 | Discharge summary in Reporting doc | Deferred from MVP | Corrected Scope §5.3 |
| 5 | Assessments extensive but Tier 2 | Structured capture + score storage only | Corrected Scope §5.2 |
| 6 | Supabase Realtime mentioned | Rejected — conflicts with mandated stack | ADR-002 |
| 7 | HS256 mentioned in some examples | Forbidden — RS256 only | ADR-004 |
| 8 | speakeasy library mentioned | Replaced by otplib | Architecture §2 |
