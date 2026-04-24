# Assumptions and Conflict Resolutions — RehabFlow MVP

## Assumptions Made (Safest Interpretation)

1. **MFA mandatory for ALL roles including Admin and Reception** — System Context says "all six roles require MFA"
2. **One patient per room in MVP** — Rooms doc §1.2. Capacity column exists for future multi-bed
3. **Admission activation = care engine start** — Physiatrist approval is the activation gate
4. **Care intervals are per-admission, not per-patient** — Same patient readmitted gets fresh config
5. **WebSocket for real-time** — Chosen over SSE/polling per user preference. Authenticated + tenant-scoped
6. **Raw pg driver** — Chosen over Knex/Drizzle for maximum RLS control per spec mandate
7. **No ORM-generated migrations** — All SQL hand-written to preserve CHECK constraints, triggers, RLS
8. **Medical Director = Physiatrist in MVP** — Auth doc maps future Medical Director to Physiatrist
9. **Break-glass clinical max 60 min** — Per Emergency Workflow spec
10. **Engineering break-glass max 30 min** — Per Emergency Workflow spec
11. **Audit log immutability enforced by DB triggers** — Prevents accidental UPDATE/DELETE
12. **Break-glass events allow status UPDATE but never DELETE** — Separate trigger
13. **Notification channel: in_app only** — Email/SMS/push are explicit MVP deferrals

## Deferred Scope (Explicitly Not Built)

Per Corrected MVP Scope §5.3:
- Predictive analytics / AI decision support
- Device/wearable integration
- Full Epic/Cerner integration
- Patient/family portal
- Custom roles
- Enterprise SSO
- Outpatient/telehealth
- External notifications (SMS/email/push)
- Advanced pharmacy intelligence
- Rich benchmarking/BI
