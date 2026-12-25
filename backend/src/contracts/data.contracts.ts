// Re-export from shared contracts package (Single Source of Truth)
export {
    type Character,
    type DialogueTurn,
    type InterviewScenario,
    type EvaluationRubric,
    type FullScenarioContext,
    type EvaluationReport,
    type StageFeedback,
    type SessionMetrics,
    type UserProgress,
    type StoryStructured,
    type StoryEntry,
    type StoryStructureResponse,
    type StoryPracticeHistory,
    type ChallengeFeedbackInput,
    type FeedbackAnalysis,
    type RealWorldChallenge,
    type RealWorldMetrics,
    type PsychologyMetrics,
    type RealWorldEvaluation
} from '@speakmate/contracts';

export type DrillPartName = 'Claim' | 'Situation' | 'Action' | 'Result' | 'Reflect' | 'Link';

export type DrillCheck = {
    name: DrillPartName;
    level: 1 | 2 | 3 | 4;
    note: string;
    quote?: string;
};

export type DrillFeedback = {
    mainFix: string;
    say: string;
    checks: DrillCheck[];
    againstSample?: string;
    worked: string[];
    fixNext: string[];
    improved: string;
    followUp: string;
};

export type DrillReviewInput = {
    question: string;
    transcript: string;
    sample?: string;
    resume?: string;
    jobDescription?: string;
    previousMainFix?: string;
};
