import { Request, Response, NextFunction } from 'express';
import { supabase } from '../config/supabase';

const CACHE_TTL_MS = 60_000;
const MAX_CACHE_ENTRIES = 1000;

type VerifiedUser = { id: string; email: string };
const AUTH_RESULT = Symbol('authResult');
const tokenCache = new Map<string, { user: VerifiedUser; expiresAt: number }>();
const inFlightChecks = new Map<string, Promise<VerifiedUser | null>>();

type AuthRequest = Request & { [AUTH_RESULT]?: VerifiedUser | null };

/**
 * Extracts the Bearer token from the Authorization header.
 */
function extractToken(req: Request): string | null {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return null;
    }
    return authHeader.slice(7);
}

// Reads JWT exp in milliseconds strictly to cap the cache lifetime after verification.
function decodeExpMs(token: string): number | null {
    try {
        const parts = token.split('.');
        if (parts.length !== 3) return null;
        const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf-8'));
        return typeof payload.exp === 'number' ? payload.exp * 1000 : null;
    } catch {
        return null;
    }
}

// Calls Supabase Auth once and caches valid results briefly without caching failures.
async function fetchAndCacheUser(token: string): Promise<VerifiedUser | null> {
    try {
        const { data, error } = await supabase.auth.getUser(token);
        if (error || !data?.user?.id) return null;

        const now = Date.now();
        const user: VerifiedUser = {
            id: data.user.id,
            email: data.user.email || '',
        };
        const expMs = decodeExpMs(token);
        const expiresAt = expMs !== null ? Math.min(now + CACHE_TTL_MS, expMs) : now + CACHE_TTL_MS;
        if (expiresAt > now) {
            if (!tokenCache.has(token) && tokenCache.size >= MAX_CACHE_ENTRIES) {
                const oldest = tokenCache.keys().next().value;
                if (oldest !== undefined) tokenCache.delete(oldest);
            }
            tokenCache.set(token, { user, expiresAt });
        }
        return user;
    } catch {
        return null;
    }
}

// Verifies a Supabase access token, reusing cached results and concurrent in-flight checks.
async function verifyToken(token: string): Promise<VerifiedUser | null> {
    const now = Date.now();
    const cached = tokenCache.get(token);
    if (cached) {
        if (cached.expiresAt > now) return cached.user;
        tokenCache.delete(token);
    }

    const inFlight = inFlightChecks.get(token);
    if (inFlight) return inFlight;

    const check = fetchAndCacheUser(token).finally(() => {
        inFlightChecks.delete(token);
    });
    inFlightChecks.set(token, check);
    return check;
}

// Resolves auth once per request so stacked auth middlewares reuse the first result.
async function resolveRequestUser(req: Request, token: string): Promise<VerifiedUser | null> {
    const authReq = req as AuthRequest;
    if (AUTH_RESULT in authReq) {
        return authReq[AUTH_RESULT] ?? null;
    }
    const user = await verifyToken(token);
    authReq[AUTH_RESULT] = user;
    return user;
}

/**
 * Auth middleware that blocks unauthenticated requests.
 * Attaches `req.user` with `id` and `email` on success.
 * Returns 401 JSON error on failure.
 */
export async function authRequired(req: Request, res: Response, next: NextFunction): Promise<void> {
    const token = extractToken(req);
    if (!token) {
        res.status(401).json({ error: 'Authorization token is required' });
        return;
    }

    const user = await resolveRequestUser(req, token);
    if (!user) {
        res.status(401).json({ error: 'Invalid or expired token' });
        return;
    }

    req.user = user;
    next();
}

/**
 * Auth middleware that attaches user info if a valid token is present,
 * but does not block unauthenticated requests (guest mode).
 */
export async function authOptional(req: Request, res: Response, next: NextFunction): Promise<void> {
    const token = extractToken(req);
    if (token) {
        const user = await resolveRequestUser(req, token);
        if (user) {
            req.user = user;
        }
    }
    next();
}
