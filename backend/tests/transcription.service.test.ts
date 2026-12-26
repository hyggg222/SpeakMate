import { describe, it, expect, vi, beforeEach } from 'vitest';

const generateContent = vi.fn();

vi.mock('../src/config/genai', () => ({
    getGenAI: () => ({ models: { generateContent } }),
    GEMINI_MODEL: 'gemini-2.5-flash',
    SAFETY_SETTINGS: [],
}));

import { TranscriptionService } from '../src/services/transcription.service';

describe('TranscriptionService', () => {
    beforeEach(() => {
        generateContent.mockReset();
        generateContent.mockResolvedValue({ text: '  hello world  ' });
    });

    it('keeps the existing Vietnamese prompt unchanged when no options are given', async () => {
        const service = new TranscriptionService();
        const result = await service.transcribeAudio(Buffer.from('abc'), 'audio/webm');

        expect(result).toBe('hello world');
        const prompt = generateContent.mock.calls[0][0].contents[0].parts[1].text as string;
        const firstLine = prompt.split('\n')[0];
        expect(firstLine).toBe(
            'Nghe đoạn audio này và viết lại CHÍNH XÁC những gì người nói, bằng tiếng Việt.'
        );
    });

    it('mentions keeping filler words when language is en and verbatim is true', async () => {
        const service = new TranscriptionService();
        await service.transcribeAudio(Buffer.from('abc'), 'audio/webm', {
            language: 'en',
            verbatim: true,
        });

        const prompt = generateContent.mock.calls[0][0].contents[0].parts[1].text as string;
        expect(prompt.toLowerCase()).toContain('filler words');
        expect(prompt).toContain('um');
        expect(prompt).toContain('English');
    });

    it('requests verbatim Vietnamese when language is vi and verbatim is true', async () => {
        const service = new TranscriptionService();
        await service.transcribeAudio(Buffer.from('abc'), 'audio/webm', {
            language: 'vi',
            verbatim: true,
        });

        const prompt = generateContent.mock.calls[0][0].contents[0].parts[1].text as string;
        expect(prompt).toContain('tiếng Việt');
        expect(prompt).toContain('từ đệm');
    });
});
