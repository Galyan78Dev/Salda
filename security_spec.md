# Security Specification — Salda Firestore Rules

## 1. Data Invariants
- Every document in `debts`, `accounts`, `paydays`, `payments`, and `userPreferences` belongs strictly to `userId == request.auth.uid`.
- Document IDs must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
- Users must be authenticated with a verified email (`request.auth.token.email_verified == true`).
- `userId` and `createdAt` are immutable after document creation.
- `createdAt` and `updatedAt` must equal `request.time`.
- Once a `DebtItem` reaches `status == 'saldada'`, financial fields cannot be arbitrarily mutated except reopening or metadata updates? Wait: terminal state locking prevents modifying settled debt unless explicit reopen or we lock settled debts from further mutations (users can delete or keep as history).
- All strings have strict `.size()` bounds and arrays (`widgetOrder`, `hiddenWidgets`) have `.size() <= 8` and element type checks.
- No PII (`email`, `phone`) is stored in any public or shared collection.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing on Debt Create**: Authenticated user A creates a debt with `userId: "userB"`. Expected: `PERMISSION_DENIED`.
2. **Shadow Field Injection on Debt Create**: User A creates a valid debt plus `isAdmin: true`. Expected: `PERMISSION_DENIED`.
3. **Unverified Email Write**: User with `email_verified: false` tries to create an account. Expected: `PERMISSION_DENIED`.
4. **Cross-User Read (`get`)**: User A tries to read User B's debt document. Expected: `PERMISSION_DENIED`.
5. **Blanket List Query**: User A queries `debts` without `where('userId', '==', uid)` returning User B's document. Expected: `PERMISSION_DENIED`.
6. **ID Poisoning**: User A tries to create `/debts/${'a'.repeat(500)}`. Expected: `PERMISSION_DENIED`.
7. **Timestamp Forgery**: User A creates a debt with `createdAt` set to a past client date instead of `request.time`. Expected: `PERMISSION_DENIED`.
8. **Immutable Owner Mutation**: User A updates their debt and changes `userId` to `"userB"`. Expected: `PERMISSION_DENIED`.
9. **Value Poisoning on Update**: User A updates `remainingAmount` to a string `"hacked"` instead of a number. Expected: `PERMISSION_DENIED`.
10. **Terminal State Violation**: User A tries to modify `totalAmount` on a debt whose `status == 'saldada'`. Expected: `PERMISSION_DENIED`.
11. **Unbounded Array Injection**: User A writes `widgetOrder` with 50 items to `userPreferences`. Expected: `PERMISSION_DENIED`.
12. **Payment Deletion/Tampering**: User A tries to update someone else's `payments` record or mutate `amount` on an immutable payment log. Expected: `PERMISSION_DENIED`.
