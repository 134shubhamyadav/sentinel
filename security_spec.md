# Paytm Sentinel — Security Specification (Firestore Rules TDD)

## 1. Data Invariants
1. **Identity Isolation**: Every user-owned document (`users`, `scamScans`, `payeeChecks`, `complaints`, `complaints/*/events`, `transactions`, `messages`) must carry `ownerId == request.auth.uid` and require `request.auth.token.email_verified == true`.
2. **PII Isolation**: User `email` and `displayName` live exclusively inside `/users/{userId}` with `allow get, update, delete` restricted strictly to `request.auth.uid == userId`. Crowdsourced `/payeeReports` never store reporter emails, phone numbers, or names.
3. **Master Gate on Subcollections**: Every operation on `/complaints/{complaintId}/events/{eventId}` fetches the parent complaint via `get()` and requires `parent.ownerId == request.auth.uid`.
4. **Immutable Fields & Temporal Integrity**: `ownerId`, `createdAt`, and `referenceCode` cannot be modified after creation. `createdAt` on create and `updatedAt` on update must equal `request.time`.
5. **Terminal State Lock**: Once a complaint reaches `status == 'Resolved'`, no further updates or child events are allowed.
6. **Strict Transitions**: Complaint status can only step forward: `Received -> Under Review -> Resolved`.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Cross-user read**: User B attempts `get` on `/users/{userA}`.
2. **Unverified email write**: Token with `email_verified: false` creates `/complaints/cmp1`.
3. **Identity spoofing**: User A creates `/scamScans/s1` with `ownerId: userB`.
4. **Shadow field injection**: User A creates `/payeeReports/r1` containing extra key `isAdmin: true`.
5. **ID poisoning**: User A creates `/transactions/<150-char junk id>`.
6. **Value poisoning**: User A updates `/complaints/c1` with `description` of 10KB string or invalid `status: 'PaidOut'`.
7. **Status shortcutting**: User A updates `/complaints/c1` directly from `Received` to `Resolved` skipping `Under Review`.
8. **Terminal state mutation**: User A updates `/complaints/c1` after `status == 'Resolved'`.
9. **Client timestamp spoofing**: User A creates `/scamScans/s1` with backdated `createdAt`.
10. **Blanket list scraping**: User B attempts `list` on `/transactions` without `where('ownerId', '==', userB)`.
11. **PII leak in community report**: User A creates `/payeeReports/r1` with extra key `reporterEmail`.
12. **Orphaned complaint event**: User A creates `/complaints/nonexistent/events/e1`.
