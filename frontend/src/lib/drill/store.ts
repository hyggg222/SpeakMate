import { GENERAL, type Folder, type Question, type Take } from "./types";

type Data = {
  profile: { resume: string; fileName?: string; updatedAt: string } | null;
  folders: Folder[];
  questions: Question[];
  takes: Take[];
};

export const KEY = "speakmate:drill:v1";
const empty = (): Data => ({ profile: null, folders: [], questions: [], takes: [] });

// Folder name as shown in the library.
export const label = (f: Folder) => (f.role ? `${f.company} · ${f.role}` : f.company);

const id = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

// Local store for profile, library and takes, saved as one JSON value.
export function createStore(storage: Pick<Storage, "getItem" | "setItem">) {
  const read = (): Data => {
    try {
      return { ...empty(), ...JSON.parse(storage.getItem(KEY) ?? "{}") };
    } catch {
      return empty();
    }
  };
  const write = (d: Data) => storage.setItem(KEY, JSON.stringify(d));
  const change = (fn: (d: Data) => void) => {
    const d = read();
    fn(d);
    write(d);
  };

  return {
    profile: () => read().profile,

    saveProfile(resume: string, fileName?: string): boolean {
      if (!resume.trim()) return false;
      const updatedAt = new Date().toISOString();
      change(
        (d) =>
          (d.profile = { resume: resume.trim(), ...(fileName ? { fileName } : {}), updatedAt }),
      );
      return true;
    },

    folders: (): Folder[] => [GENERAL, ...read().folders],

    addFolder(f: Omit<Folder, "id">): Folder | null {
      if (!f.company.trim()) return null;
      const folder: Folder = {
        id: id(),
        company: f.company.trim(),
        role: f.role.trim(),
        ...(f.jobDescription?.trim() ? { jobDescription: f.jobDescription.trim() } : {}),
      };
      change((d) => d.folders.push(folder));
      return folder;
    },

    deleteFolder(folderId: string) {
      if (folderId === GENERAL.id) return;
      change((d) => {
        const gone = new Set(d.questions.filter((q) => q.folderId === folderId).map((q) => q.id));
        d.folders = d.folders.filter((f) => f.id !== folderId);
        d.questions = d.questions.filter((q) => !gone.has(q.id));
        d.takes = d.takes.filter((t) => !gone.has(t.questionId));
      });
    },

    questions: (folderId: string) => read().questions.filter((q) => q.folderId === folderId),

    addQuestion(folderId: string, text: string, sample?: string): Question | null {
      if (!text.trim()) return null;
      const q: Question = {
        id: id(),
        folderId,
        text: text.trim(),
        ...(sample?.trim() ? { sample: sample.trim() } : {}),
      };
      change((d) => d.questions.push(q));
      return q;
    },

    // Links or clears a Story Bank story and its title on a question.
    setStory(questionId: string, storyId?: string, storyTitle?: string) {
      change((d) => {
        const q = d.questions.find((x) => x.id === questionId);
        if (!q) return;
        if (storyId) {
          q.storyId = storyId;
          if (storyTitle) q.storyTitle = storyTitle;
          else delete q.storyTitle;
        } else {
          delete q.storyId;
          delete q.storyTitle;
        }
      });
    },

    // Number of takes recorded today, by local date.
    takesToday: () =>
      read().takes.filter((t) => new Date(t.createdAt).toDateString() === new Date().toDateString())
        .length,

    takes: (questionId: string) => read().takes.filter((t) => t.questionId === questionId),

    addTake(questionId: string, t: Omit<Take, "id" | "questionId" | "n" | "createdAt">): Take {
      const take: Take = {
        ...t,
        id: id(),
        questionId,
        n: read().takes.filter((x) => x.questionId === questionId).length + 1,
        createdAt: new Date().toISOString(),
      };
      change((d) => d.takes.push(take));
      return take;
    },
  };
}

export type Store = ReturnType<typeof createStore>;
