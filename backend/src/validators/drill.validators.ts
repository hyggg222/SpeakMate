import { z } from 'zod';

/**
 * POST /api/practice/drill/review
 */
export const drillReviewSchema = z.object({
    question: z.string().trim().min(1, 'question is required').max(2000),
    transcript: z.string().trim().min(1, 'transcript is required').max(10000),
    sample: z.string().trim().max(5000).optional(),
    resume: z.string().trim().max(20000).optional(),
    jobDescription: z.string().trim().max(10000).optional(),
    previousMainFix: z.string().trim().max(500).optional(),
});
