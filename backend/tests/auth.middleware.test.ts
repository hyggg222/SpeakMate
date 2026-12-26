import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Request, Response, NextFunction } from 'express';

const getUser = vi.hoisted(() => vi.fn());

vi.mock('../src/config/supabase', () => ({
    supabase: {
        auth: {
            getUser,
        },
    },
}));

import { authRequired, authOptional } from '../src/middleware/auth.middleware';

function makeJwt(sub: string, email = `${sub}@example.com`, expOffsetSec = 3600): string {
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(
        JSON.stringify({
            sub,
            email,
            exp: Math.floor(Date.now() / 1000) + expOffsetSec,
        })
    ).toString('base64url');
    return `${header}.${payload}.sig`;
}

function makeReq(token?: string): Request {
    return {
        headers: token ? { authorization: `Bearer ${token}` } : {},
    } as Request;
}

function makeRes() {
    const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn().mockReturnThis(),
    };
    return res as unknown as Response & {
        status: ReturnType<typeof vi.fn>;
        json: ReturnType<typeof vi.fn>;
    };
}

describe('auth middleware', () => {
    beforeEach(() => {
        getUser.mockReset();
    });

    it('returns 401 for a forged token', async () => {
        const forged = makeJwt('victim-1', 'victim@example.com');
        getUser.mockResolvedValueOnce({ data: { user: null }, error: { message: 'invalid signature' } });
        const req = makeReq(forged);
        const res = makeRes();
        const next = vi.fn() as unknown as NextFunction;

        await authRequired(req, res, next);

        expect(res.status).toHaveBeenCalledWith(401);
        expect(next).not.toHaveBeenCalled();
        expect(req.user).toBeUndefined();
    });

    it('sets req.user for a valid token', async () => {
        const token = makeJwt('valid-user-1', 'alice@example.com');
        getUser.mockResolvedValueOnce({
            data: { user: { id: 'valid-user-1', email: 'alice@example.com' } },
            error: null,
        });
        const req = makeReq(token);
        const res = makeRes();
        const next = vi.fn() as unknown as NextFunction;

        await authRequired(req, res, next);

        expect(next).toHaveBeenCalledTimes(1);
        expect(req.user).toEqual({ id: 'valid-user-1', email: 'alice@example.com' });
        expect(res.status).not.toHaveBeenCalled();
        expect(getUser).toHaveBeenCalledWith(token);
    });

    it('returns 401 when getUser returns an error', async () => {
        const token = makeJwt('error-user-1', 'bob@example.com');
        getUser.mockResolvedValueOnce({
            data: { user: { id: 'error-user-1', email: 'bob@example.com' } },
            error: { message: 'Token revoked' },
        });
        const req = makeReq(token);
        const res = makeRes();
        const next = vi.fn() as unknown as NextFunction;

        await authRequired(req, res, next);

        expect(res.status).toHaveBeenCalledWith(401);
        expect(next).not.toHaveBeenCalled();
        expect(req.user).toBeUndefined();
    });

    it('caches a valid token lookup across calls', async () => {
        const token = makeJwt('cached-user-1', 'carol@example.com');
        getUser.mockResolvedValueOnce({
            data: { user: { id: 'cached-user-1', email: 'carol@example.com' } },
            error: null,
        });

        const firstReq = makeReq(token);
        const firstNext = vi.fn() as unknown as NextFunction;
        await authRequired(firstReq, makeRes(), firstNext);

        const secondReq = makeReq(token);
        const secondNext = vi.fn() as unknown as NextFunction;
        await authRequired(secondReq, makeRes(), secondNext);

        expect(getUser).toHaveBeenCalledTimes(1);
        expect(firstNext).toHaveBeenCalledTimes(1);
        expect(secondNext).toHaveBeenCalledTimes(1);
        expect(secondReq.user).toEqual({ id: 'cached-user-1', email: 'carol@example.com' });
    });

    it('leaves req.user unset and calls next for authOptional with a forged token', async () => {
        const forged = makeJwt('victim-2', 'victim2@example.com');
        getUser.mockResolvedValueOnce({ data: { user: null }, error: { message: 'invalid signature' } });
        const req = makeReq(forged);
        const res = makeRes();
        const next = vi.fn() as unknown as NextFunction;

        await authOptional(req, res, next);

        expect(next).toHaveBeenCalledTimes(1);
        expect(req.user).toBeUndefined();
        expect(res.status).not.toHaveBeenCalled();
    });

    it('checks getUser only once when authOptional and authRequired run on the same request', async () => {
        const badToken = makeJwt('outage-user-1', 'outage@example.com');
        getUser.mockResolvedValueOnce({ data: { user: null }, error: { message: 'timeout' } });
        const req = makeReq(badToken);
        const optRes = makeRes();
        const optNext = vi.fn() as unknown as NextFunction;
        const reqRes = makeRes();
        const reqNext = vi.fn() as unknown as NextFunction;

        await authOptional(req, optRes, optNext);
        await authRequired(req, reqRes, reqNext);

        expect(getUser).toHaveBeenCalledTimes(1);
        expect(optNext).toHaveBeenCalledTimes(1);
        expect(reqRes.status).toHaveBeenCalledWith(401);
        expect(reqNext).not.toHaveBeenCalled();
    });

    it('shares one in-flight getUser call for concurrent requests with the same token', async () => {
        const token = makeJwt('concurrent-user-1', 'dan@example.com');
        let resolveGetUser!: (value: unknown) => void;
        getUser.mockImplementationOnce(
            () =>
                new Promise((resolve) => {
                    resolveGetUser = resolve;
                })
        );

        const req1 = makeReq(token);
        const req2 = makeReq(token);
        const next1 = vi.fn() as unknown as NextFunction;
        const next2 = vi.fn() as unknown as NextFunction;

        const p1 = authRequired(req1, makeRes(), next1);
        const p2 = authRequired(req2, makeRes(), next2);

        resolveGetUser({
            data: { user: { id: 'concurrent-user-1', email: 'dan@example.com' } },
            error: null,
        });
        await Promise.all([p1, p2]);

        expect(getUser).toHaveBeenCalledTimes(1);
        expect(req1.user).toEqual({ id: 'concurrent-user-1', email: 'dan@example.com' });
        expect(req2.user).toEqual({ id: 'concurrent-user-1', email: 'dan@example.com' });
        expect(next1).toHaveBeenCalledTimes(1);
        expect(next2).toHaveBeenCalledTimes(1);
    });
});
