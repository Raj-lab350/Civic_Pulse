# CivicPulse Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default Deny**: No collection or Storage object is readable or writable unless explicitly permitted.
2. **Role Integrity**: Self-registration (`users/{uid}`) is strictly locked to `role == 'citizen'`. Neither `users/{uid}` updates by owners nor arbitrary writes can grant `admin` or `worker` roles.
3. **PII Isolation**: Private contact details (`email`, `phone`, `contactPhone`, `citizenId`, private photographs) never appear in `publicComplaints`. Only `complaints/{complaintId}` holds private citizen/contact details, readable solely by the reporting citizen, the assigned worker, and verified administrators.
4. **Workflow Integrity**:
   - Citizens create complaints strictly with `status == 'submitted'`, `assignedWorkerId == ''`, and `citizenId == request.auth.uid`.
   - Workers can only read complaints assigned to `request.auth.uid`, and can only transition `assigned -> in_progress` or `in_progress -> completion_requested` (never `resolved`).
   - Only verified administrators (`isAdmin()`) can assign departments/workers, override priority, approve resolutions (`resolved`), or reject spam (`rejected_spam`).
   - Citizens can confirm or dispute a `resolved` complaint.
5. **Temporal & Audit Integrity**: `createdAt`, `updatedAt`, and `timestamp` fields must equal `request.time`. Real `complaints/{complaintId}/events/{eventId}` audit records are immutable.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Privilege Escalation on Registration**: `users/{uid}` create with `{ role: 'admin', ... }` by non-admin -> `PERMISSION_DENIED`.
2. **Role Tampering on Profile Update**: `users/{uid}` update changing `{ role: 'worker' }` by owner -> `PERMISSION_DENIED`.
3. **Ghost Field Shadow Update**: `complaints/{id}` create or update adding `{ isVerifiedAdmin: true }` -> `PERMISSION_DENIED`.
4. **Unverified Email Spoofing**: Admin-matching email with `email_verified: false` -> `PERMISSION_DENIED`.
5. **Citizen Status Bypass**: Citizen creates complaint with `{ status: 'resolved', assignedWorkerId: 'otherUid' }` -> `PERMISSION_DENIED`.
6. **IDOR Complaint Read**: Citizen A calls `get()` on Citizen B's private `complaints/{id}` -> `PERMISSION_DENIED`.
7. **Blanket Query Scraping**: Citizen calls `list()` on `complaints` without `where('citizenId', '==', uid)` -> `PERMISSION_DENIED`.
8. **Worker Self-Assignment**: Worker updates unassigned complaint to `{ assignedWorkerId: workerUid }` -> `PERMISSION_DENIED`.
9. **Worker Unverified Resolution**: Worker updates assigned complaint to `{ status: 'resolved' }` -> `PERMISSION_DENIED`.
10. **Audit Trail Tampering**: Citizen or Worker edits or deletes `complaints/{id}/events/{eventId}` -> `PERMISSION_DENIED`.
11. **Timestamp Forgery**: Client submits `createdAt` or `updatedAt` != `request.time` -> `PERMISSION_DENIED`.
12. **Path Poisoning / Resource Exhaustion**: Client writes `complaintId` > 128 chars or `description` > 2000 chars or invalid characters `../` -> `PERMISSION_DENIED`.
