# Security Specification (`security_spec.md`)

## 1. Data Invariants
1. **Default-Deny Baseline**: Every path not explicitly matched is denied for both read and write.
2. **Admin Authorization**: Only a signed-in user with a verified email matching `msreja.2019@gmail.com` or an existing `/admins/{uid}` document can create/update/delete apps, update site pages, or read/manage contact messages.
3. **Public Catalog Scoping**: Unauthenticated visitors can only read and list `/apps` documents where `status == 'published'`. Draft and review apps remain strictly admin-only.
4. **Site Content Integrity**: Public visitors can only read `/site_pages` documents for the six known public IDs (`brand`, `home`, `privacy`, `about`, `terms`, `contact`) where `isPublic == true`.
5. **PII Isolation on Contact Submissions**: Anyone may submit a validated `/contact_messages/{messageId}` with `status == 'new'`, but reading, listing, updating, or deleting submissions is strictly restricted to admins.
6. **Strict Schema & Temporal Integrity**: All writes validate required and allowed keys, type safety, string lengths, bounded list sizes, valid document IDs, immutable `createdAt`/`ownerId`, and server-assigned `request.time` timestamps.

## 2. Adversarial "Dirty Dozen" Payloads
1. Unauthenticated create on `/apps/fake-app` -> `PERMISSION_DENIED`.
2. Spoofed admin email (`msreja.2019@gmail.com`) with `email_verified: false` updating `/site_pages/home` -> `PERMISSION_DENIED`.
3. Non-admin authenticated user listing `/apps` without `status == 'published'` -> `PERMISSION_DENIED`.
4. Non-admin authenticated user reading `/apps/draft-app` where `status == 'draft'` -> `PERMISSION_DENIED`.
5. Non-admin reading or listing `/contact_messages` (PII leak attempt) -> `PERMISSION_DENIED`.
6. Public visitor creating `/contact_messages/msg1` with `status: 'resolved'` -> `PERMISSION_DENIED`.
7. Public visitor creating `/contact_messages/msg2` with shadow field `isAdmin: true` -> `PERMISSION_DENIED`.
8. Admin creating `/apps/bad$id!` with invalid path ID characters -> `PERMISSION_DENIED`.
9. Admin creating `/apps/test-app` with `ownerId` different from `request.auth.uid` -> `PERMISSION_DENIED`.
10. Admin creating `/apps/test-app` with client-supplied `createdAt` instead of `request.time` -> `PERMISSION_DENIED`.
11. Admin updating `/apps/test-app` with `screenshots` list exceeding 8 entries -> `PERMISSION_DENIED`.
12. Regular user creating `/admins/{ownUid}` to self-escalate privileges -> `PERMISSION_DENIED`.
