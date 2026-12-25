import { describe, it, expect, vi, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';

const generateContent = vi.fn();

vi.mock('../src/config/genai', () => ({
    getGenAI: () => ({ models: { generateContent } }),
    GEMINI_MODEL: 'gemini-2.5-flash',
    SAFETY_SETTINGS: [],
}));

import drillRoutes from '../src/routes/drill.routes';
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

function createTestApp() {
    const app = express();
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
});
