import { describe, it, expect, vi, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';

const generateContent = vi.fn();
const getDrillState = vi.hoisted(() => vi.fn());
const saveDrillState = vi.hoisted(() => vi.fn());
const getUser = vi.hoisted(() =>
    vi.fn(async (token: string) => {
        if (token === 'token-abc') {
            return { data: { user: { id: 'user-abc', email: 'user-abc@example.com' } }, error: null };
        }
        if (token === 'token-xyz') {
            return { data: { user: { id: 'user-xyz', email: 'user-xyz@example.com' } }, error: null };
        }
        return { data: { user: null }, error: { message: 'Invalid token' } };
    })
);

vi.mock('../src/config/supabase', () => ({
    supabase: {
        auth: {
            getUser,
        },
    },
}));

vi.mock('../src/config/genai', () => ({
    getGenAI: () => ({ models: { generateContent } }),
    GEMINI_MODEL: 'gemini-2.5-flash',
    SAFETY_SETTINGS: [],
}));

vi.mock('../src/services/database.service', () => ({
    DatabaseService: class {
        getDrillState = getDrillState;
        saveDrillState = saveDrillState;
    },
}));

import drillRoutes, { drillStateJson } from '../src/routes/drill.routes';
import { DrillAgent } from '../src/agents/drill.agent';
import { TranscriptionService } from '../src/services/transcription.service';
import { AudioService } from '../src/services/audio.service';

const validFeedback = {
    mainFix: 'Quantify your result.',
    say: 'I reduced latency by 35%.',
    checks: [{ name: 'Claim', level: 3, note: 'Clear headline.' }],
    worked: ['Direct opening'],
    fixNext: ['Add a metric'],
    improved: 'The short answer is I cut latency by 35%.',
    followUp: 'What was the hardest trade-off?',
};

function makeToken(sub = 'user-123'): string {
    if (sub === 'user-abc') return 'token-abc';
    if (sub === 'user-xyz') return 'token-xyz';
    return `invalid-${sub}`;
}

const sampleDrillData = {
    profile: { resume: 'Intern', updatedAt: '2026-12-26T00:00:00.000Z' },
    folders: [{ id: 'f1', company: 'Shopee', role: 'Backend' }],
    questions: [{ id: 'q1', folderId: 'f1', text: 'Why Shopee?', storyId: 's1' }],
    takes: [{ id: 't1', questionId: 'q1', n: 1, transcript: 'hello' }],
};

function createTestApp() {
    const app = express();
    app.use('/api/practice/drill/state', drillStateJson);
    app.use(express.json());
    app.use((req, _res, next) => {
        req.language = (req.headers['x-language'] as string) || 'vi';
        next();
    });
    app.use('/api/practice/drill', drillRoutes);
    return app;
}

describe('Drill routes', () => {
    const app = createTestApp();

    beforeEach(() => {
        vi.restoreAllMocks();
        generateContent.mockReset();
        getDrillState.mockReset();
        saveDrillState.mockReset();
    });

    describe('POST /api/practice/drill/review', () => {
        it('returns 200 with the feedback', async () => {
            const spy = vi.spyOn(DrillAgent.prototype, 'review').mockResolvedValueOnce(validFeedback);

            const res = await request(app)
                .post('/api/practice/drill/review')
                .set('X-Language', 'en')
                .send({
                    question: 'Tell me about a tough bug.',
                    transcript: 'I debugged a race condition.',
                });

            expect(res.status).toBe(200);
            expect(res.body).toEqual(validFeedback);
            expect(spy).toHaveBeenCalledTimes(1);
            expect(spy.mock.calls[0][1]).toBe('en');
        });

        it('uses X-Language vi and ignores body language', async () => {
            const spy = vi.spyOn(DrillAgent.prototype, 'review').mockResolvedValueOnce(validFeedback);

            const res = await request(app)
                .post('/api/practice/drill/review')
                .set('X-Language', 'vi')
                .send({
                    question: 'Tell me about a tough bug.',
                    transcript: 'I debugged a race condition.',
                    language: 'fr',
                });

            expect(res.status).toBe(200);
            expect(spy).toHaveBeenCalledTimes(1);
            expect(spy.mock.calls[0][0]).not.toHaveProperty('language');
            expect(spy.mock.calls[0][1]).toBe('vi');
        });

        it('treats any X-Language other than vi as en', async () => {
            const spy = vi.spyOn(DrillAgent.prototype, 'review').mockResolvedValueOnce(validFeedback);

            const res = await request(app)
                .post('/api/practice/drill/review')
                .set('X-Language', 'fr')
                .send({
                    question: 'Tell me about a tough bug.',
                    transcript: 'I debugged a race condition.',
                });

            expect(res.status).toBe(200);
            expect(spy).toHaveBeenCalledTimes(1);
            expect(spy.mock.calls[0][1]).toBe('en');
        });

        it('returns 400 for an empty transcript', async () => {
            const res = await request(app)
                .post('/api/practice/drill/review')
                .send({
                    question: 'Tell me about a tough bug.',
                    transcript: '   ',
                });

            expect(res.status).toBe(400);
            expect(res.body).toHaveProperty('error', 'Validation failed');
            expect(res.body).toHaveProperty('details');
        });

        it('returns 400 for a 10001-char transcript', async () => {
            const res = await request(app)
                .post('/api/practice/drill/review')
                .send({
                    question: 'Tell me about a tough bug.',
                    transcript: 'a'.repeat(10001),
                });

            expect(res.status).toBe(400);
            expect(res.body).toHaveProperty('error', 'Validation failed');
        });

        it('returns 502 when the agent throws', async () => {
            vi.spyOn(DrillAgent.prototype, 'review').mockRejectedValueOnce(new Error('invalid output'));

            const res = await request(app)
                .post('/api/practice/drill/review')
                .send({
                    question: 'Tell me about a tough bug.',
                    transcript: 'I fixed it.',
                });

            expect(res.status).toBe(502);
            expect(res.body).toHaveProperty('error');
        });
    });

    describe('POST /api/practice/drill/transcribe', () => {
        it('returns 200 with transcript and always uses language en with verbatim true even when X-Language is vi', async () => {
            const spy = vi
                .spyOn(TranscriptionService.prototype, 'transcribeAudio')
                .mockResolvedValueOnce('um I fixed the bug');

            const res = await request(app)
                .post('/api/practice/drill/transcribe')
                .set('X-Language', 'vi')
                .attach('audio', Buffer.from('fake-audio'), {
                    filename: 'answer.webm',
                    contentType: 'audio/webm',
                });

            expect(res.status).toBe(200);
            expect(res.body).toEqual({ transcript: 'um I fixed the bug' });
            expect(spy).toHaveBeenCalledTimes(1);
            expect(spy.mock.calls[0][1]).toBe('audio/webm');
            expect(spy.mock.calls[0][2]).toEqual({ language: 'en', verbatim: true });
        });

        it('returns 400 when an extra text field is sent', async () => {
            const res = await request(app)
                .post('/api/practice/drill/transcribe')
                .set('X-Language', 'en')
                .field('language', 'fr')
                .attach('audio', Buffer.from('fake-audio'), {
                    filename: 'answer.webm',
                    contentType: 'audio/webm',
                });

            expect(res.status).toBe(400);
            expect(res.body).toHaveProperty('error');
        });

        it('treats any X-Language other than vi as en', async () => {
            const spy = vi
                .spyOn(TranscriptionService.prototype, 'transcribeAudio')
                .mockResolvedValueOnce('um I fixed the bug');

            const res = await request(app)
                .post('/api/practice/drill/transcribe')
                .set('X-Language', 'fr')
                .attach('audio', Buffer.from('fake-audio'), {
                    filename: 'answer.webm',
                    contentType: 'audio/webm',
                });

            expect(res.status).toBe(200);
            expect(spy).toHaveBeenCalledTimes(1);
            expect(spy.mock.calls[0][2]).toEqual({ language: 'en', verbatim: true });
        });

        it('transcodes audio/mp4 to audio/wav before transcribing', async () => {
            const mp4Buffer = Buffer.from('safari-mp4');
            const wavBuffer = Buffer.from('transcoded-wav');
            const needsTranscode = vi
                .spyOn(AudioService.prototype, 'isTranscodingRequired')
                .mockReturnValueOnce(true);
            const transcode = vi
                .spyOn(AudioService.prototype, 'transcodeToPcm')
                .mockResolvedValueOnce(wavBuffer);
            const transcribe = vi
                .spyOn(TranscriptionService.prototype, 'transcribeAudio')
                .mockResolvedValueOnce('hello from safari');

            const res = await request(app)
                .post('/api/practice/drill/transcribe')
                .set('X-Language', 'en')
                .attach('audio', mp4Buffer, {
                    filename: 'answer.mp4',
                    contentType: 'audio/mp4',
                });

            expect(res.status).toBe(200);
            expect(res.body).toEqual({ transcript: 'hello from safari' });
            expect(needsTranscode).toHaveBeenCalledWith('audio/mp4');
            expect(transcode).toHaveBeenCalledWith(mp4Buffer);
            expect(transcribe).toHaveBeenCalledWith(wavBuffer, 'audio/wav', {
                language: 'en',
                verbatim: true,
            });
        });

        it('passes audio/webm through without transcoding', async () => {
            const webmBuffer = Buffer.from('chrome-webm');
            const transcode = vi.spyOn(AudioService.prototype, 'transcodeToPcm');
            const transcribe = vi
                .spyOn(TranscriptionService.prototype, 'transcribeAudio')
                .mockResolvedValueOnce('hello from chrome');

            const res = await request(app)
                .post('/api/practice/drill/transcribe')
                .set('X-Language', 'en')
                .attach('audio', webmBuffer, {
                    filename: 'answer.webm',
                    contentType: 'audio/webm',
                });

            expect(res.status).toBe(200);
            expect(transcode).not.toHaveBeenCalled();
            expect(transcribe).toHaveBeenCalledWith(webmBuffer, 'audio/webm', {
                language: 'en',
                verbatim: true,
            });
        });

        it('returns 422 when transcript is empty', async () => {
            vi.spyOn(TranscriptionService.prototype, 'transcribeAudio').mockResolvedValueOnce('   ');

            const res = await request(app)
                .post('/api/practice/drill/transcribe')
                .set('X-Language', 'en')
                .attach('audio', Buffer.from('silence'), {
                    filename: 'silence.webm',
                    contentType: 'audio/webm',
                });

            expect(res.status).toBe(422);
            expect(res.body).toEqual({ error: 'No speech recognised' });
        });

        it('returns 400 when no file is uploaded', async () => {
            const res = await request(app)
                .post('/api/practice/drill/transcribe')
                .set('X-Language', 'en');

            expect(res.status).toBe(400);
            expect(res.body).toHaveProperty('error');
        });

        it('returns 400 for text/plain mimetype', async () => {
            const res = await request(app)
                .post('/api/practice/drill/transcribe')
                .set('X-Language', 'en')
                .attach('audio', Buffer.from('not audio'), {
                    filename: 'notes.txt',
                    contentType: 'text/plain',
                });

            expect(res.status).toBe(400);
            expect(res.body).toHaveProperty('error');
        });

        it('returns 400 when file exceeds 10 MB', async () => {
            const big = Buffer.alloc(10 * 1024 * 1024 + 1);
            const res = await request(app)
                .post('/api/practice/drill/transcribe')
                .set('X-Language', 'en')
                .attach('audio', big, {
                    filename: 'big.webm',
                    contentType: 'audio/webm',
                });

            expect(res.status).toBe(400);
            expect(res.body).toHaveProperty('error');
        });
    });

    describe('GET /api/practice/drill/state', () => {
        it('returns 401 without auth', async () => {
            const res = await request(app).get('/api/practice/drill/state');
            expect(res.status).toBe(401);
            expect(getDrillState).not.toHaveBeenCalled();
        });

        it('returns null data when the user has no saved state', async () => {
            getDrillState.mockResolvedValueOnce(null);

            const res = await request(app)
                .get('/api/practice/drill/state')
                .set('Authorization', `Bearer ${makeToken('user-abc')}`);

            expect(res.status).toBe(200);
            expect(res.body).toEqual({ data: null, updatedAt: null, userId: 'user-abc' });
            expect(getDrillState).toHaveBeenCalledWith('user-abc');
        });

        it('returns existing state and updatedAt', async () => {
            const updatedAt = '2026-12-26T10:00:00.000Z';
            getDrillState.mockResolvedValueOnce({ data: sampleDrillData, updatedAt });

            const res = await request(app)
                .get('/api/practice/drill/state')
                .set('Authorization', `Bearer ${makeToken('user-abc')}`);

            expect(res.status).toBe(200);
            expect(res.body).toEqual({ data: sampleDrillData, updatedAt, userId: 'user-abc' });
            expect(getDrillState).toHaveBeenCalledWith('user-abc');
        });

        it('returns 500 with a short message when loading fails', async () => {
            getDrillState.mockRejectedValueOnce(new Error('db down'));

            const res = await request(app)
                .get('/api/practice/drill/state')
                .set('Authorization', `Bearer ${makeToken('user-abc')}`);

            expect(res.status).toBe(500);
            expect(res.body).toEqual({ error: expect.any(String) });
        });
    });

    describe('PUT /api/practice/drill/state', () => {
        it('returns 401 without auth', async () => {
            const res = await request(app)
                .put('/api/practice/drill/state')
                .send({ data: sampleDrillData, ownerId: 'user-xyz' });

            expect(res.status).toBe(401);
            expect(saveDrillState).not.toHaveBeenCalled();
        });

        it('saves valid data with the user id from the token', async () => {
            const updatedAt = '2026-12-26T11:00:00.000Z';
            saveDrillState.mockResolvedValueOnce(updatedAt);

            const res = await request(app)
                .put('/api/practice/drill/state')
                .set('Authorization', `Bearer ${makeToken('user-xyz')}`)
                .send({ data: sampleDrillData, ownerId: 'user-xyz' });

            expect(res.status).toBe(200);
            expect(res.body).toEqual({ updatedAt });
            expect(saveDrillState).toHaveBeenCalledWith('user-xyz', sampleDrillData);
        });

        it('returns 409 and saves nothing when ownerId does not match the token user', async () => {
            const res = await request(app)
                .put('/api/practice/drill/state')
                .set('Authorization', `Bearer ${makeToken('user-xyz')}`)
                .send({ data: sampleDrillData, ownerId: 'user-other' });

            expect(res.status).toBe(409);
            expect(res.body).toEqual({ error: 'Owner mismatch' });
            expect(saveDrillState).not.toHaveBeenCalled();
        });

        it('returns 400 when ownerId is missing', async () => {
            const res = await request(app)
                .put('/api/practice/drill/state')
                .set('Authorization', `Bearer ${makeToken('user-xyz')}`)
                .send({ data: sampleDrillData });

            expect(res.status).toBe(400);
            expect(saveDrillState).not.toHaveBeenCalled();
        });

        it('returns 400 for an invalid shape', async () => {
            const res = await request(app)
                .put('/api/practice/drill/state')
                .set('Authorization', `Bearer ${makeToken('user-xyz')}`)
                .send({
                    ownerId: 'user-xyz',
                    data: { profile: 'not-an-object', folders: [], questions: [], takes: [] },
                });

            expect(res.status).toBe(400);
            expect(saveDrillState).not.toHaveBeenCalled();
        });

        it('returns 200 for a 300 kB valid body using drillStateJson', async () => {
            expect(typeof drillStateJson).toBe('function');
            const updatedAt = '2026-12-26T11:30:00.000Z';
            saveDrillState.mockResolvedValueOnce(updatedAt);
            const largeData = {
                profile: { resume: 'r'.repeat(300 * 1024) },
                folders: [],
                questions: [],
                takes: [],
            };

            const res = await request(app)
                .put('/api/practice/drill/state')
                .set('Authorization', `Bearer ${makeToken('user-xyz')}`)
                .send({ data: largeData, ownerId: 'user-xyz' });

            expect(res.status).toBe(200);
            expect(res.body).toEqual({ updatedAt });
            expect(saveDrillState).toHaveBeenCalledWith('user-xyz', largeData);
        });

        it('returns 413 when the body is larger than 2 MB', async () => {
            const huge = 'a'.repeat(2 * 1024 * 1024 + 100);
            const res = await request(app)
                .put('/api/practice/drill/state')
                .set('Authorization', `Bearer ${makeToken('user-xyz')}`)
                .send({
                    ownerId: 'user-xyz',
                    data: {
                        profile: { resume: huge },
                        folders: [],
                        questions: [],
                        takes: [],
                    },
                });

            expect(res.status).toBe(413);
            expect(saveDrillState).not.toHaveBeenCalled();
        });

        it('returns 500 with a short message when saving fails', async () => {
            saveDrillState.mockRejectedValueOnce(new Error('db down'));

            const res = await request(app)
                .put('/api/practice/drill/state')
                .set('Authorization', `Bearer ${makeToken('user-xyz')}`)
                .send({ data: sampleDrillData, ownerId: 'user-xyz' });

            expect(res.status).toBe(500);
            expect(res.body).toEqual({ error: expect.any(String) });
        });
    });
});
