import type { NextFunction, Request, Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import fs from 'node:fs';
import path from 'node:path';

export interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
}

export function loadFirebaseAppletConfig(): FirebaseAppletConfig {
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf-8');
  const parsed = JSON.parse(raw) as Partial<FirebaseAppletConfig>;
  if (!parsed.projectId || !parsed.firestoreDatabaseId) {
    throw new Error('Missing projectId or firestoreDatabaseId in firebase-applet-config.json');
  }
  return {
    projectId: parsed.projectId,
    firestoreDatabaseId: parsed.firestoreDatabaseId,
  };
}

let cachedProjectId: string | null = null;
let cachedDatabaseId: string | null = null;

function ensureAdminAuth() {
  if (!cachedProjectId || !cachedDatabaseId) {
    const cfg = loadFirebaseAppletConfig();
    cachedProjectId = cfg.projectId;
    cachedDatabaseId = cfg.firestoreDatabaseId;
  }
  const app = getApps().length ? getApp() : initializeApp({ projectId: cachedProjectId });
  return { auth: getAuth(app), projectId: cachedProjectId, databaseId: cachedDatabaseId };
}

export interface AuthenticatedRequest extends Request {
  authUser?: {
    uid: string;
    email: string;
    emailVerified: boolean;
    idToken: string;
    role: 'citizen' | 'worker' | 'admin';
  };
}

export function isAllowedOrigin(origin: string | undefined, hostHeader: string | undefined, appUrl?: string): boolean {
  if (!origin) return true; // same-origin or server-to-server without Origin header
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (hostHeader && parsed.host === hostHeader) return true;
    if (appUrl) {
      try {
        const appParsed = new URL(appUrl);
        if (parsed.origin === appParsed.origin) return true;
      } catch {
        // ignore invalid APP_URL
      }
    }
    if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
      return parsed.port === '3000' || parsed.port === '';
    }
    if (parsed.hostname.endsWith('.run.app') && parsed.protocol === 'https:') {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function securityHeadersMiddleware(req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(self), microphone=(self), camera=()');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' https://apis.google.com https://accounts.google.com https://www.gstatic.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data: blob: https://*.tile.openstreetmap.org https://firebasestorage.googleapis.com https://storage.googleapis.com https://*.googleusercontent.com",
      "connect-src 'self' https://*.googleapis.com https://apis.google.com https://*.firebaseio.com https://*.firebaseapp.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firebasestorage.googleapis.com wss://*.firebaseio.com",
      "frame-src 'self' https://accounts.google.com https://apis.google.com https://*.firebaseapp.com",
      "object-src 'none'",
      "base-uri 'self'",
    ].join('; ')
  );

  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host']?.toString() || req.headers.host;
  if (origin && isAllowedOrigin(origin, host, process.env.APP_URL)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  }

  if (req.method === 'OPTIONS') {
    if (origin && !isAllowedOrigin(origin, host, process.env.APP_URL)) {
      res.status(403).json({ error: 'Origin not allowed' });
      return;
    }
    res.status(204).end();
    return;
  }

  next();
}

interface RateBucket {
  count: number;
  resetAt: number;
}

export function createRateLimiter(options: { windowMs: number; max: number; keyFn: (req: Request) => string }) {
  const buckets = new Map<string, RateBucket>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    if (buckets.size > 2000) {
      for (const [k, v] of buckets.entries()) {
        if (v.resetAt <= now) buckets.delete(k);
      }
    }

    const key = options.keyFn(req);
    const existing = buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    if (existing.count >= options.max) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: 'Too many requests. Please wait briefly before trying again.',
        retryAfterSeconds: retryAfterSec,
      });
      return;
    }

    existing.count += 1;
    next();
  };
}

async function fetchFirestoreDocWithUserToken(
  projectId: string,
  databaseId: string,
  docPath: string,
  idToken: string
): Promise<{ exists: boolean; fields?: Record<string, { booleanValue?: boolean; stringValue?: string }> }> {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents/${docPath}`;
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
  if (response.status === 404 || response.status === 403) {
    return { exists: false };
  }
  if (!response.ok) {
    return { exists: false };
  }
  const data = (await response.json()) as { fields?: Record<string, { booleanValue?: boolean; stringValue?: string }> };
  return { exists: true, fields: data.fields };
}

export async function requireVerifiedAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return;
    }

    const idToken = authHeader.slice('Bearer '.length).trim();
    if (!idToken || idToken.length > 8192) {
      res.status(401).json({ error: 'Invalid authorization token.' });
      return;
    }

    const { auth, projectId, databaseId } = ensureAdminAuth();
    const decoded: DecodedIdToken = await auth.verifyIdToken(idToken);

    if (!decoded.uid || !decoded.email || decoded.email_verified !== true) {
      res.status(403).json({ error: 'A verified email account is required.' });
      return;
    }

    // Check if account is disabled in Firestore (evaluated using caller's own verified ID token)
    const userDoc = await fetchFirestoreDocWithUserToken(projectId, databaseId, `users/${decoded.uid}`, idToken);
    if (userDoc.exists && userDoc.fields?.disabled?.booleanValue === true) {
      res.status(403).json({ error: 'This account has been disabled by an administrator.' });
      return;
    }

    let role: 'citizen' | 'worker' | 'admin' = 'citizen';
    if (decoded.email === 'rajbohare7116@gmail.com') {
      role = 'admin';
    } else {
      const adminDoc = await fetchFirestoreDocWithUserToken(projectId, databaseId, `admins/${decoded.uid}`, idToken);
      if (adminDoc.exists) {
        role = 'admin';
      } else {
        const workerDoc = await fetchFirestoreDocWithUserToken(projectId, databaseId, `workers/${decoded.uid}`, idToken);
        if (workerDoc.exists && workerDoc.fields?.active?.booleanValue === true) {
          role = 'worker';
        }
      }
    }

    req.authUser = {
      uid: decoded.uid,
      email: decoded.email,
      emailVerified: true,
      idToken,
      role,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication session.' });
  }
}

export function validateBase64ImagePayload(
  base64Input: string,
  declaredMimeType: string
): { valid: true; buffer: Buffer; base64Clean: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp' } | { valid: false; error: string } {
  const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'] as const;
  if (!allowedMimes.includes(declaredMimeType as (typeof allowedMimes)[number])) {
    return { valid: false, error: 'Unsupported image format. Use JPEG, PNG, or WebP.' };
  }

  let base64Clean = base64Input.trim();
  const dataPrefixMatch = /^data:(image\/(?:jpeg|png|webp));base64,/i.exec(base64Clean);
  if (dataPrefixMatch) {
    base64Clean = base64Clean.slice(dataPrefixMatch[0].length);
  }

  if (!base64Clean || !/^[A-Za-z0-9+/=\r\n]+$/.test(base64Clean)) {
    return { valid: false, error: 'Malformed base64 image payload.' };
  }

  const buffer = Buffer.from(base64Clean, 'base64');
  if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
    return { valid: false, error: 'Image file must be under 5 MB.' };
  }

  // Verify actual magic bytes to reject spoofed non-image uploads
  const isJpeg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a;
  const isWebp =
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  if (declaredMimeType === 'image/jpeg' && !isJpeg) {
    return { valid: false, error: 'File contents do not match JPEG signature.' };
  }
  if (declaredMimeType === 'image/png' && !isPng) {
    return { valid: false, error: 'File contents do not match PNG signature.' };
  }
  if (declaredMimeType === 'image/webp' && !isWebp) {
    return { valid: false, error: 'File contents do not match WebP signature.' };
  }

  return {
    valid: true,
    buffer,
    base64Clean: buffer.toString('base64'),
    mimeType: declaredMimeType as 'image/jpeg' | 'image/png' | 'image/webp',
  };
}

export function sanitizeTextForPrompt(input: string, maxLen: number): string {
  return input
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/<\/?untrusted_[^>]*>/gi, '')
    .trim()
    .slice(0, maxLen);
}
