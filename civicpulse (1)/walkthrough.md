# Security Summary

**Reviewed Files**: 14
**Issues Resolved**: 4

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Storage Read Scope | `storage.rules` | 21 | Any signed-in user could query direct Firebase Storage paths if known. | Medium | Fixed | Restricted direct Storage `read` access strictly to the uploading owner (`request.auth.uid == citizenId` / `workerId`). |
| Server Fingerprinting | `server.ts` | 18 | Express included the default `X-Powered-By` response header. | Low | Fixed | Disabled `x-powered-by` on the Express app instance. |
| CSP Auth Compatibility | `server/security.ts` | 77 | Firebase Auth popup domains needed explicit inclusion in `connect-src` and `frame-src`. | Low | Fixed | Added `https://apis.google.com` and `https://*.firebaseapp.com` to `connect-src` and `frame-src`. |
| URL Coordinate Coercion | `src/components/ComplaintDetailModal.tsx` | 248 | External map link interpolated stored coordinates directly. | Low | Fixed | Coerced coordinates with `Number(...)` before building map links. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `server/geminiService.ts` | `GEMINI_API_KEY` is read strictly from server `process.env` and never bundled or sent to the browser. |
| Token & Role Verification | `server/security.ts` | Every protected AI endpoint verifies the Firebase ID token via `firebase-admin/auth`, checks `email_verified`, checks disabled status, and resolves roles from Firestore using the caller's token. |
| Default-Deny Firestore Rules | `firestore.rules` | Starts with `allow read, write: if false;`, isolates PII from `publicComplaints`, locks citizen self-registration to `citizen`, and enforces state-machine transitions per role. |
| File Upload Validation | `server/security.ts` | Validates image MIME types (`image/jpeg`, `image/png`, `image/webp`), enforces a 5 MB limit, and inspects binary magic bytes to reject spoofed uploads. |
| Rate Limiting & CORS | `server.ts`, `server/security.ts` | Applies sliding-window rate limits per IP and per user UID, and restricts CORS to approved local/Cloud Run origins. |
| Prompt Injection Guard | `server/geminiService.ts` | Wraps citizen inputs in delimited tags, strips control characters, and validates Gemini JSON responses with `zod` schemas. |

## PoC Verification

### Unauthenticated Access & Path Traversal Guards on AI Endpoints

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unauthorized API Invocation & Input Validation Bypass |
| Impact | High |
| Affected File | `server.ts:46-93` |
| Test Scenario | `POST /api/ai/analyze-image` without Bearer token; `POST /api/ai/demo-analyze` with `{"sampleId":"../../etc/passwd"}` |

#### How It Was Fixed
Protected AI routes require `requireVerifiedAuth`, which validates the Firebase ID token and verified email status before parsing payloads. The public demo route restricts `sampleId` to a 3-value `zod` enum mapped to allowlisted asset paths.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unauthenticated `POST /api/ai/analyze-image` reaches `requireVerifiedAuth` (`server/security.ts:135`) | Missing `Bearer` header returns HTTP `401` |
| 2 | Traversal `POST /api/ai/demo-analyze` reaches `DemoAnalyzeSchema.safeParse` (`server.ts:51`) | Non-enum `sampleId` rejected with HTTP `400` |
| 3 | Spoofed SVG labeled `image/jpeg` reaches `validateBase64ImagePayload` (`server/security.ts:218`) | JPEG magic-byte check fails and rejects payload |

#### Conclusion
**Fix Verified** - Unauthenticated callers, path traversal strings, and spoofed image uploads are rejected before reaching Gemini or disk reads.
