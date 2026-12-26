import express, { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { DrillController } from '../controllers/drill.controller';
import { authOptional, authRequired } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { drillReviewSchema, drillStateSchema } from '../validators/drill.validators';

const router = Router();
const drillController = new DrillController();

export const drillStateJson = express.json({ limit: '2mb' });

const MAX_AUDIO_BYTES = 10 * 1024 * 1024;

const drillLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please try again in a minute.' },
});

const drillStateLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please try again in a minute.' },
});

const upload = multer({
    storage: multer.memoryStorage(),
    // busboy increments parts on the closing boundary, so 2 allows exactly 1 uploaded part.
    limits: { fileSize: MAX_AUDIO_BYTES, fields: 0, files: 1, parts: 2 },
});

// Parses a single audio file and returns 400 for size or upload errors.
function uploadAudio(req: Request, res: Response, next: NextFunction): void {
    upload.single('audio')(req, res, (err: unknown) => {
        if (err instanceof multer.MulterError) {
            if (err.code === 'LIMIT_FILE_SIZE') {
                res.status(400).json({ error: 'Audio file must be 10 MB or smaller' });
                return;
            }
            res.status(400).json({ error: err.message });
            return;
        }
        if (err) {
            res.status(400).json({ error: 'Invalid file upload' });
            return;
        }
        next();
    });
}

router.use(authOptional);

router.post('/transcribe', drillLimiter, uploadAudio, (req, res) =>
    drillController.transcribe(req, res)
);

router.post('/review', drillLimiter, validate(drillReviewSchema), (req, res) =>
    drillController.review(req, res)
);

router.get('/state', authRequired, (req, res) =>
    drillController.getState(req, res)
);

router.put('/state', authRequired, drillStateLimiter, validate(drillStateSchema), (req, res) =>
    drillController.saveState(req, res)
);

export default router;
