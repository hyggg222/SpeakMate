import { describe, it, expect, vi, beforeEach } from 'vitest';

const generateContent = vi.fn();

vi.mock('../src/config/genai', () => ({
    getGenAI: () => ({ models: { generateContent } }),
    GEMINI_MODEL: 'gemini-2.5-flash',
    SAFETY_SETTINGS: [],
}));

import { DrillAgent } from '../src/agents/drill.agent';
import type { DrillFeedback, DrillReviewInput } from '../src/contracts/data.contracts';

function makeFeedback(overrides: Record<string, unknown> = {}) {
    return {
        mainFix: 'Add a number to your result.',
        say: 'I reduced latency by 35%.',
        checks: [
            { name: 'Claim', level: 3, note: 'Clear headline.', quote: 'The short answer is' },
            { name: 'Situation', level: 3, note: 'Concise context.' },
            { name: 'Action', level: 4, note: 'Strong ownership.' },
            { name: 'Result', level: 2, note: 'No metric.' },
            { name: 'Reflect', level: 3, note: 'Good lesson.' },
            { name: 'Link', level: 3, note: 'Connected to the role.' },
        ],
        againstSample: 'More specific than the sample.',
        worked: ['Clear opening'],
        fixNext: ['Quantify the outcome'],
        improved: 'The short answer is I cut deploy time by half.',
        followUp: 'How did you measure the improvement?',
        ...overrides,
    };
}

const baseInput: DrillReviewInput = {
    question: 'Tell me about a time you fixed a slow system.',
    transcript: 'The short answer is I fixed our API. It was slow so I profiled it and added caching.',
    sample: 'I cut p99 latency from 900ms to 200ms.',
    previousMainFix: 'Start with a one-sentence claim.',
};

describe('DrillAgent', () => {
    beforeEach(() => {
        generateContent.mockReset();
    });

    it('returns a DrillFeedback for valid model JSON', async () => {
        const expected = makeFeedback();
        generateContent.mockResolvedValueOnce({ text: JSON.stringify(expected) });

        const agent = new DrillAgent();
        const result: DrillFeedback = await agent.review(baseInput, 'en');

        expect(result.mainFix).toBe(expected.mainFix);
        expect(result.checks).toHaveLength(6);
        expect(result.againstSample).toBe(expected.againstSample);
        expect(result.worked).toEqual(expected.worked);
        expect(result.fixNext).toEqual(expected.fixNext);
        expect(result.improved).toBe(expected.improved);
        expect(result.followUp).toBe(expected.followUp);
        expect(generateContent).toHaveBeenCalledTimes(1);
    });

    it('drops checks with an unknown or duplicate name', async () => {
        const payload = makeFeedback({
            checks: [
                { name: 'Claim', level: 3, note: 'First claim.' },
                { name: 'Bonus', level: 4, note: 'Unknown part.' },
                { name: 'Claim', level: 1, note: 'Duplicate claim.' },
                { name: 'Result', level: 2, note: 'Needs a number.' },
            ],
        });
        generateContent.mockResolvedValueOnce({ text: JSON.stringify(payload) });

        const agent = new DrillAgent();
        const result = await agent.review(baseInput, 'en');

        expect(result.checks).toEqual([
            { name: 'Claim', level: 3, note: 'First claim.' },
            { name: 'Result', level: 2, note: 'Needs a number.' },
        ]);
    });

    it('throws after 3 calls when level is 7 every time', async () => {
        const badPayload = makeFeedback({
            checks: [{ name: 'Claim', level: 7, note: 'Out of range.' }],
        });
        generateContent.mockResolvedValue({ text: JSON.stringify(badPayload) });

        const agent = new DrillAgent();
        await expect(agent.review(baseInput, 'en')).rejects.toThrow();
        expect(generateContent).toHaveBeenCalledTimes(3);
    }, 10000);

    it('puts question, transcript, sample and previousMainFix in the user prompt', async () => {
        generateContent.mockResolvedValueOnce({ text: JSON.stringify(makeFeedback()) });

        const agent = new DrillAgent();
        await agent.review(baseInput, 'en');

        const call = generateContent.mock.calls[0][0];
        const userText = call.contents[0].parts[0].text as string;
        expect(userText).toContain(baseInput.question);
        expect(userText).toContain(baseInput.transcript);
        expect(userText).toContain(baseInput.sample);
        expect(userText).toContain(baseInput.previousMainFix);
    });

    it('omits againstSample when no sample is provided', async () => {
        generateContent.mockResolvedValueOnce({ text: JSON.stringify(makeFeedback()) });

        const agent = new DrillAgent();
        const result = await agent.review(
            { question: baseInput.question, transcript: baseInput.transcript },
            'en'
        );

        expect(result.againstSample).toBeUndefined();
    });

    it('uses the Vietnamese system template when language is vi', async () => {
        generateContent.mockResolvedValueOnce({ text: JSON.stringify(makeFeedback()) });

        const agent = new DrillAgent();
        await agent.review(baseInput, 'vi');

        const call = generateContent.mock.calls[0][0];
        const systemInstruction = call.config.systemInstruction as string;
        expect(systemInstruction).toContain('tiếng Việt');
    });

    it('keeps quote markers like [inaudible] unchanged while sanitizing note placeholders', async () => {
        const rawQuote = 'I fixed  [inaudible]  the bug';
        const payload = makeFeedback({
            checks: [
                {
                    name: 'Claim',
                    level: 3,
                    note: 'Check [placeholder]  here.',
                    quote: rawQuote,
                },
            ],
        });
        generateContent.mockResolvedValueOnce({ text: JSON.stringify(payload) });

        const agent = new DrillAgent();
        const result = await agent.review(baseInput, 'en');

        expect(result.checks[0].quote).toBe(rawQuote);
        expect(result.checks[0].note).toBe('Check here.');
    });
});
