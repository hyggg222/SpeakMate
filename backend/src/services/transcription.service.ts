/**
 * TranscriptionService — transcribes audio using Gemini 2.5 Flash.
 * Sends audio as inline_data, returns Vietnamese transcript.
 */
import { getGenAI, GEMINI_MODEL, SAFETY_SETTINGS } from '../config/genai';

export interface TranscribeOptions {
    language?: 'vi' | 'en';
    verbatim?: boolean;
}

const VI_DEFAULT_PROMPT = `Nghe đoạn audio này và viết lại CHÍNH XÁC những gì người nói, bằng tiếng Việt.
Yêu cầu:
- Ghi lại nguyên văn, không tóm tắt, không suy đoán.
- Thêm dấu câu tự nhiên.
- Nếu có nhiều người nói, phân biệt bằng "Người 1:", "Người 2:", v.v.
- Nếu không nghe rõ đoạn nào, ghi: [không nghe rõ].
- Chỉ trả về transcript, không giải thích thêm.`;

const EN_VERBATIM_PROMPT = `Listen to this audio and write down EXACTLY what the speaker said, in English.
Requirements:
- Transcribe verbatim: keep filler words (um, uh, er, ah, hmm), repetitions, and false starts.
- Do not summarize, clean up, or guess.
- Add natural punctuation.
- If a segment is unintelligible, write: [inaudible].
- Return only the transcript, with no extra explanation.`;

const VI_VERBATIM_PROMPT = `Nghe đoạn audio này và viết lại CHÍNH XÁC những gì người nói, bằng tiếng Việt.
Yêu cầu:
- Ghi lại nguyên văn: giữ nguyên các từ đệm (ừm, ờ, à, ơ, hmm), chỗ lặp từ và nói dở rồi sửa lại.
- Không tóm tắt, không làm mượt, không suy đoán.
- Thêm dấu câu tự nhiên.
- Nếu không nghe rõ đoạn nào, ghi: [không nghe rõ].
- Chỉ trả về transcript, không giải thích thêm.`;

// Picks the transcription prompt from optional language and verbatim flags.
function selectPrompt(options?: TranscribeOptions): string {
    if (!options?.verbatim) return VI_DEFAULT_PROMPT;
    return options.language === 'en' ? EN_VERBATIM_PROMPT : VI_VERBATIM_PROMPT;
}

export class TranscriptionService {
    private modelName = GEMINI_MODEL;

    /**
     * Transcribe audio buffer to text using Gemini multimodal.
     * @param audioBuffer - Raw audio bytes (WAV, MP3, M4A)
     * @param mimeType - MIME type of the audio (e.g. 'audio/wav', 'audio/mpeg')
     * @param options - Optional language and verbatim settings
     * @returns Transcribed text
     */
    async transcribeAudio(audioBuffer: Buffer, mimeType: string, options?: TranscribeOptions): Promise<string> {
        const audioB64 = audioBuffer.toString('base64');

        const response = await getGenAI().models.generateContent({
            model: this.modelName,
            contents: [{
                role: 'user',
                parts: [
                    { inlineData: { mimeType, data: audioB64 } },
                    { text: selectPrompt(options) }
                ]
            }],
            config: {
                temperature: 0.1,
                safetySettings: SAFETY_SETTINGS,
            }
        });

        return (response.text || '').trim();
    }
}
