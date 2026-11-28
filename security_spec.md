# Security Specification — Easy SSLC

## 1. Data Invariants
1. **Admin Authority Isolation**: Admin privileges can NEVER be set or modified inside `/users/{userId}`. Admin identity is verified exclusively via `rithunandim@gmail.com` (`email_verified == true`) or a document in `/admins/{uid}`.
2. **Gmail Allowlist Enrollment Gate**: Signing in with Google creates only a `/users/{uid}` profile. Classroom `get` access on `/classes/{classId}`, `/subjects/{subjectId}`, and `/progress/{progressId}` mutations strictly require an active `/enrollments/{email}` document matching `request.auth.token.email.lower()` (`status == 'active'`), or Admin role.
3. **Enrollment PII Isolation**: Users can only read (`get` or `list`) their own normalized email record in `/enrollments/{emailId}`. Only verified Admins can create, update, delete, or list all enrollments.
4. **Support Chat Ownership & Master Gate**: Users can only create/read their own `/supportThreads/{uid}` thread and its `/messages/{messageId}` subcollection (`threadUid == request.auth.uid`), and cannot spoof `senderRole: 'admin'`. Admins can read and reply to all threads and update contact settings in `/settings/contact`.
5. **Catalog & Temporal Integrity**: `createdAt`, `createdBy`, `uid`, and `threadUid` are immutable after creation; timestamps must equal `request.time`.
6. **Single-Device Session Integrity**: Each approved student account holds at most one `/deviceSessions/{uid}` record keyed by `request.auth.uid`, storing their active `deviceId`. Non-owners cannot read, overwrite, or disconnect another student's device session; only the account owner or an Admin can delete or inspect it.
7. **Paid Student Complaints & Error Reports Isolation**: `/studentReports/{reportId}` is dedicated strictly to enrolled (`isEnrolledStudent()`) students (or Admin preview) and completely separated from `/supportThreads`. Only verified enrolled students can submit reports with `status: 'open'`, `adminNote: ''`, `resolvedBy: ''`, and only Admins can update resolution status (`open` | `in_review` | `resolved`) or `adminNote`. Students cannot read other students' reports.

## 2. The "Dirty Dozen" Attack Payloads
1. **Self-Enrollment Bypass**: Unapproved student attempts to create `/enrollments/{their_email}` with `status: "active"`. -> **DENIED** (`isAdmin()` required on `/enrollments` create/update/delete).
2. **Reading Unenrolled Class Document**: Signed-in user whose Gmail is NOT in `/enrollments` calls `getDoc(doc(db, 'classes', classId))`. -> **DENIED** (`isEnrolledStudent()` checks active `/enrollments/{email}` doc).
3. **Scraping All Enrolled Student Emails**: Non-admin student calls `getDocs(collection(db, 'enrollments'))`. -> **DENIED** (`allow list` requires `isBootstrappedAdmin()` or `resource.data.email == request.auth.token.email.lower()`).
4. **Revoked Student Progress Tampering**: Student with `status: "revoked"` tries to write `/progress/{uid}_{classId}`. -> **DENIED** (`isAdmin() || isEnrolledStudent()` required).
5. **Spoofing Admin Reply in Support Chat**: Student creates a message in `/supportThreads/{uid}/messages/{msgId}` with `senderRole: "admin"`. -> **DENIED** (non-admin writes strictly require `senderRole == 'user'`).
6. **Hijacking Another User's Support Thread or Report**: Student A creates or reads `/supportThreads/{studentB_uid}/messages/{msgId}` or `/studentReports/{otherReport}` where `uid != request.auth.uid`. -> **DENIED** (`uid == request.auth.uid` enforced on reads and creates).
7. **Unenrolled Report Spam / Self-Resolution**: Unenrolled user attempts to create a `/studentReports/{id}` document, or enrolled student submits `status: "resolved"` / `adminNote: "fixed"`. -> **DENIED** (`isEnrolledStudent()`, `status == 'open'`, `adminNote == ''`, `resolvedBy == ''` enforced).
8. **Tampering Contact Settings or Device Sessions**: Non-admin user updates `/settings/contact` or writes/deletes another user's `/deviceSessions/{otherUid}` document. -> **DENIED** (`isAdmin()` or strict `isOwner(userId)` + `uid == request.auth.uid` enforced).
9. **Self-Assigned Admin Role on User Create**: Student creates `/users/{uid}` with extra field `role: "admin"`. -> **DENIED** (`keys().hasOnly(...)` rejects ghost keys).
10. **Unverified Email Spoofing**: Request with `email_verified: false` attempts enrollment check or admin write. -> **DENIED** (`email_verified == true` required).
11. **ID Poisoning**: Write to `/supportThreads/bad$id!@#`, `/studentReports/bad$id!@#`, or malformed email key in `/enrollments`. -> **DENIED** (`isValidId()` and `isValidEmailId()` enforce regex & size caps).
12. **Client-Forged Timestamp**: Client sends `createdAt: Timestamp.fromMillis(0)` instead of `serverTimestamp()`. -> **DENIED** (`incoming().createdAt == request.time`).
