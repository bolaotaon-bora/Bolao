# Security Specification — Bolão Ta On

## 1. Data Invariants
1. **Admin Authority:** Only an authenticated user with verified email `bolaotaon@gmail.com` (`request.auth.token.email_verified == true`) is granted administrative permissions to manage pools, Pix settings, view all users, and approve/reject participations.
2. **PII Isolation:** Every document in `/users/{userId}` and `/participations/{participationId}` contains personal data (`email`, `cpf`, `whatsapp`, `pixKey`). Non-admin users may only `get` and `list` documents where `userId == request.auth.uid`.
3. **Immutable Ownership & Anti-Escalation:** Users cannot create a profile with `role: 'admin'`, cannot modify `role`, `uid`, `email`, or `createdAt`, and cannot approve their own participation (`status: 'confirmado'`).
4. **Financial Integrity:** On participation creation, `poolId` must reference an existing pool whose `status == 'aberto'`, `unitPrice` must match the pool's `quotaPrice`, and `totalAmount` must match `quotas * unitPrice` (within `< 0.01` rounding tolerance).
5. **Receipt Validation:** Moving a participation to `em_analise` requires an `https://` URL (`receiptUrl.size() >= 12 && receiptUrl.size() <= 500`).
6. **Temporal Integrity:** All `createdAt` (on create) and `updatedAt` (on create/update) fields must equal `request.time`.
7. **Strict Keys & Size Bounds:** Every entity helper checks `hasAll` and `hasOnly` on create, `affectedKeys().hasOnly(...)` on update, and `.size()` on every string field.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Role Escalation on Signup:** `{ "uid": "u1", "email": "attacker@gmail.com", "role": "admin", ... }` -> DENIED (`role` must be `'user'`).
2. **Spoofed Admin Email (Unverified):** Token `{ email: "bolaotaon@gmail.com", email_verified: false }` creating a pool -> DENIED (`email_verified == true` required).
3. **Shadow Field Injection on Profile:** Adding `{ "isVerified": true }` when creating/updating `/users/u1` -> DENIED (`hasOnly`).
4. **Self-Approved Participation:** Creating `/participations/p1_u1` with `{ "status": "confirmado" }` -> DENIED (`status` must be `'aguardando_envio'` or `'em_analise'`).
5. **Price Tampering:** Creating participation with `unitPrice: 0.01` when pool `quotaPrice` is `25` -> DENIED (cross-doc `get()` check).
6. **Total Tampering:** Creating participation with `quotas: 5, unitPrice: 25, totalAmount: 25` -> DENIED (`abs(totalAmount - quotas * unitPrice) < 0.01`).
7. **Joining Closed Pool:** Creating participation referencing a pool with `status: 'fechado'` -> DENIED (`pool.status == 'aberto'`).
8. **Cross-User PII Read:** User `u2` reading `/users/u1` or querying `/participations` without `where('userId', '==', 'u2')` -> DENIED.
9. **Modifying Confirmed Participation:** User `u1` updating `quotas` or `receiptUrl` on a participation whose existing status is `'confirmado'` -> DENIED (terminal state lock for non-admin).
10. **Fake Timestamp:** Creating pool/profile/participation with client-supplied `createdAt: "2020-01-01"` -> DENIED (`request.time`).
11. **Insecure Receipt URL:** Submitting `status: 'em_analise'` with `receiptUrl: "javascript:alert(1)"` -> DENIED (`https://` check).
12. **ID Poisoning:** Creating document at `/pools/` with a 150-char or special-char ID -> DENIED (`isValidId`).
