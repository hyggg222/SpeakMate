import { z } from 'zod';
import type { DrillCheck, DrillFeedback, DrillPartName, DrillReviewInput } from '../contracts/data.contracts';
import { getGenAI, GEMINI_MODEL, SAFETY_SETTINGS } from '../config/genai';
import { sanitizeObj } from '../utils/sanitize';
import { PromptService, Lang } from '../services/prompt.service';

const PART_NAMES = new Set<DrillPartName>(['Claim', 'Situation', 'Action', 'Result', 'Reflect', 'Link']);

const rawCheckSchema = z.object({
    name: z.string(),
    level: z.number().int().min(1).max(4),
    note: z.string(),
    quote: z.string().optional(),
});

const rawFeedbackSchema = z.object({
    mainFix: z.string(),
    say: z.string(),
    checks: z.array(rawCheckSchema),
    againstSample: z.string().optional(),
    worked: z.array(z.string()).min(1).max(3),
    fixNext: z.array(z.string()).min(1).max(3),
    improved: z.string(),
    followUp: z.string(),
});

function toLang(language?: string): Lang {
    return language === 'vi' ? 'vi' : 'en';
}

// Reviews a spoken interview answer against CEL + STARR and validates the JSON response.
export class DrillAgent {
    private modelName = GEMINI_MODEL;
    private promptService: PromptService;

    constructor() {
        this.promptService = new PromptService();
    }

    // Calls Gemini up to 3 times with backoff until the response matches DrillFeedback.
    public async review(input: DrillReviewInput, language: string = 'en'): Promise<DrillFeedback> {
        const lang = toLang(language);
        const maxAttempts = 3;
        let lastError: unknown;

        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
            try {
                const promptText = this.promptService.buildDrillReviewUserPrompt(input, lang);
                const response = await getGenAI().models.generateContent({
                    model: this.modelName,
                    contents: [{ role: 'user', parts: [{ text: promptText }] }],
                    config: {
                        systemInstruction: this.promptService.getDrillReviewSystemPrompt(lang),
                        responseMimeType: 'application/json',
                        temperature: 0.2,
                        safetySettings: SAFETY_SETTINGS,
                    },
                });

                const text = response.text || '{}';
                return this.parseFeedback(JSON.parse(text), Boolean(input.sample));
            } catch (error) {
                lastError = error;
                console.error(`[DrillAgent] review attempt ${attempt}/${maxAttempts} failed:`, error);
                if (attempt < maxAttempts) await new Promise((r) => setTimeout(r, 1000 * attempt));
            }
        }
        throw lastError;
    }

    // Validates model JSON, drops unknown or duplicate check names, sanitizes text except quotes, and strips againstSample when unused.
    private parseFeedback(raw: unknown, hasSample: boolean): DrillFeedback {
        const parsed = rawFeedbackSchema.parse(raw);
        const seen = new Set<DrillPartName>();
        const checks: DrillCheck[] = [];

        for (const check of parsed.checks) {
            if (!PART_NAMES.has(check.name as DrillPartName)) continue;
            const name = check.name as DrillPartName;
            if (seen.has(name)) continue;
            seen.add(name);
            checks.push({
                name,
                level: check.level as 1 | 2 | 3 | 4,
                note: sanitizeObj(check.note),
                ...(check.quote ? { quote: check.quote } : {}),
            });
        }

        const feedback: DrillFeedback = {
            mainFix: sanitizeObj(parsed.mainFix),
            say: sanitizeObj(parsed.say),
            checks,
            worked: sanitizeObj(parsed.worked),
            fixNext: sanitizeObj(parsed.fixNext),
            improved: sanitizeObj(parsed.improved),
            followUp: sanitizeObj(parsed.followUp),
        };

        if (hasSample && parsed.againstSample) {
            feedback.againstSample = sanitizeObj(parsed.againstSample);
        }

        return feedback;
    }
}
