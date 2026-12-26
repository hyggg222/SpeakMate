// Shared data shapes for profile, library, takes and feedback.

export type Metrics = {
  words: number;
  seconds: number;
  wpm: number;
  fillersPer100: number;
  fillers: number;
  i: number;
  we: number;
};

export type Folder = { id: string; company: string; role: string; jobDescription?: string };

export type Question = {
  id: string;
  folderId: string;
  text: string;
  sample?: string;
  storyId?: string;
  storyTitle?: string;
};

export type StoryRef = { id: string; title: string };

export type StoryCompare = {
  coverageScore: number;
  missedParts: string[];
  addedParts: string[];
  feedback: string;
  suggestedUpdates?: string;
};

export type PartName = "Claim" | "Situation" | "Action" | "Result" | "Reflect" | "Link";

export type Check = {
  name: PartName;
  level: 1 | 2 | 3 | 4;
  note: string;
  quote?: string;
};

export type Feedback = {
  mainFix: string;
  say: string;
  checks: Check[];
  againstSample?: string;
  worked: string[];
  fixNext: string[];
  improved: string;
  followUp: string;
};

export type Take = {
  id: string;
  questionId: string;
  n: number;
  transcript: string;
  seconds: number;
  metrics: Metrics;
  feedback: Feedback;
  story?: StoryCompare & { title: string };
  createdAt: string;
};

export const GENERAL: Folder = { id: "general", company: "General", role: "" };

export type Audio = { blob: Blob; seconds: number };

export type Recorder = { start(): Promise<void>; stop(): Promise<Audio> };

export type ReviewInput = {
  question: string;
  sample?: string;
  resume: string;
  jobDescription?: string;
  transcript: string;
  previousMainFix?: string;
};

export type Deps = {
  recorder: Recorder;
  transcribe: (audio: Audio) => Promise<{ transcript: string }>;
  review: (input: ReviewInput) => Promise<Feedback>;
  readPdf: (file: File) => Promise<string>;
  listStories: () => Promise<StoryRef[]>;
  compareStory: (storyId: string, transcript: string) => Promise<StoryCompare>;
  loadState: () => Promise<{ data: unknown | null; userId: string }>;
  saveState: (data: unknown, ownerId: string) => Promise<void>;
  onSignIn: (cb: () => void) => () => void;
  demo?: boolean;
};
