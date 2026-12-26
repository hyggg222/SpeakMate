import { Request, Response } from 'express';
import { DrillAgent } from '../agents/drill.agent';
import { AudioService } from '../services/audio.service';
import { DatabaseService } from '../services/database.service';
import { TranscriptionService } from '../services/transcription.service';
import { drillReviewSchema } from '../validators/drill.validators';

const drillAgent = new DrillAgent();
const audioService = new AudioService();
const databaseService = new DatabaseService();
const transcriptionService = new TranscriptionService();

function toLang(language?: string): 'vi' | 'en' {
    return language === 'vi' ? 'vi' : 'en';
}

// Handles audio transcription and CEL + STARR review for the interview drill.
export class DrillController {
    // Transcribes an uploaded audio file verbatim in English.
    public async transcribe(req: Request, res: Response): Promise<void> {
        if (!req.file) {
            res.status(400).json({ error: 'Audio file is required' });
            return;
        }
        if (!req.file.mimetype.startsWith('audio/')) {
            res.status(400).json({ error: 'File must be an audio file' });
            return;
        }

        try {
            let finalBuffer = req.file.buffer;
            let mimeType = req.file.mimetype;
            if (audioService.isTranscodingRequired(mimeType)) {
                finalBuffer = await audioService.transcodeToPcm(req.file.buffer);
                mimeType = 'audio/wav';
            }

            const transcript = await transcriptionService.transcribeAudio(
                finalBuffer,
                mimeType,
                { language: 'en', verbatim: true }
            );
            const trimmed = (transcript || '').trim();
            if (!trimmed) {
                res.status(422).json({ error: 'No speech recognised' });
                return;
            }
            res.status(200).json({ transcript: trimmed });
        } catch (err) {
            console.error('[DrillController] transcribe failed:', err);
            res.status(502).json({ error: 'Failed to transcribe audio' });
        }
    }

    // Reviews a drill answer transcript and returns structured feedback.
    public async review(req: Request, res: Response): Promise<void> {
        const input = drillReviewSchema.parse(req.body);
        const language = toLang(req.language);

        try {
            const feedback = await drillAgent.review(input, language);
            res.status(200).json(feedback);
        } catch (err) {
            console.error('[DrillController] review failed:', err);
            res.status(502).json({ error: 'Failed to review answer' });
        }
    }

    // Loads the signed-in user's saved drill state document.
    public async getState(req: Request, res: Response): Promise<void> {
        const userId = req.user?.id;
        if (!userId) {
            res.status(401).json({ error: 'Authorization token is required' });
            return;
        }
        try {
            const state = await databaseService.getDrillState(userId);
            if (!state) {
                res.status(200).json({ data: null, updatedAt: null, userId });
                return;
            }
            res.status(200).json({ data: state.data, updatedAt: state.updatedAt, userId });
        } catch (err) {
            console.error('[DrillController] getState failed:', err);
            res.status(500).json({ error: 'Failed to load drill state' });
        }
    }

    // Saves the signed-in user's drill state document.
    public async saveState(req: Request, res: Response): Promise<void> {
        const userId = req.user?.id;
        if (!userId) {
            res.status(401).json({ error: 'Authorization token is required' });
            return;
        }
        const { data, ownerId } = req.body;
        if (ownerId !== userId) {
            res.status(409).json({ error: 'Owner mismatch' });
            return;
        }
        try {
            const updatedAt = await databaseService.saveDrillState(userId, data);
            res.status(200).json({ updatedAt });
        } catch (err) {
            console.error('[DrillController] saveState failed:', err);
            res.status(500).json({ error: 'Failed to save drill state' });
        }
    }
}
