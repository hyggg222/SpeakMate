import { describe, it, expect } from 'vitest';
import { PromptService } from '../src/services/prompt.service';

describe('PromptService.getDrillReviewSystemPrompt', () => {
    const promptService = new PromptService();

    // Line 1 must describe the spoken transcript as English, not Vietnamese
    it('describes the transcript as English in the vi prompt', () => {
        const prompt = promptService.getDrillReviewSystemPrompt('vi');
        const firstLine = prompt.split('\n')[0];

        expect(firstLine).toContain('tiếng Anh');
        expect(firstLine).not.toContain('tiếng Việt');
    });

    // Coaching fields stay Vietnamese while lines the candidate says must be English
    it('asks for coaching in Vietnamese and model lines in English', () => {
        const prompt = promptService.getDrillReviewSystemPrompt('vi');
        const languageRule = prompt.split('\n').find((line) => line.includes('Giữ nguyên "quote"'));

        expect(languageRule).toBeDefined();
        expect(languageRule).toMatch(/note.*mainFix.*worked.*fixNext.*tiếng Việt/);
        expect(languageRule).toMatch(/say.*improved.*followUp.*tiếng Anh/);
    });

    // JSON shape hints must remind the model to write say, improved, followUp in English
    it('marks say, improved, and followUp as English in the vi JSON shape', () => {
        const prompt = promptService.getDrillReviewSystemPrompt('vi');
        const lines = prompt.split('\n');

        for (const field of ['say', 'improved', 'followUp']) {
            const fieldLine = lines.find((line) => line.trimStart().startsWith(`"${field}":`));
            expect(fieldLine).toBeDefined();
            expect(fieldLine).toContain('tiếng Anh');
        }
    });
});
