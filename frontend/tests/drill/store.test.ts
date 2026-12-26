import { describe, expect, it, vi } from "vitest";
import { createStore, label } from "@/lib/drill/store";
import { GENERAL } from "@/lib/drill/types";

describe("store", () => {
  it("has no profile at first and refuses an empty resume", () => {
    const s = createStore(localStorage);
    expect(s.profile()).toBeNull();
    expect(s.saveProfile("   ")).toBe(false);
    expect(s.profile()).toBeNull();
  });

  it("keeps the resume across reloads", () => {
    createStore(localStorage).saveProfile("Intern at Shopee");
    expect(localStorage.getItem("speakmate:drill:v1")).not.toBeNull();
    expect(createStore(localStorage).profile()?.resume).toBe("Intern at Shopee");
  });

  it("starts with the General folder and adds job folders", () => {
    const s = createStore(localStorage);
    expect(s.folders()).toEqual([GENERAL]);
    const f = s.addFolder({ company: "Shopee", role: "Backend intern" });
    expect(label(f!)).toBe("Shopee · Backend intern");
    expect(createStore(localStorage).folders().map(label)).toEqual([
      "General",
      "Shopee · Backend intern",
    ]);
  });

  it("refuses a folder with no company", () => {
    expect(createStore(localStorage).addFolder({ company: " ", role: "x" })).toBeNull();
  });

  it("adds questions to a folder and refuses empty ones", () => {
    const s = createStore(localStorage);
    expect(s.addQuestion("general", "  ")).toBeNull();
    const q = s.addQuestion("general", "Tell me about yourself", "I am...");
    expect(s.questions("general")).toEqual([q]);
  });

  it("numbers takes per question", () => {
    const s = createStore(localStorage);
    const q = s.addQuestion("general", "Q")!;
    const base = {
      transcript: "t",
      seconds: 0,
      metrics: {
        words: 0,
        seconds: 0,
        wpm: 0,
        fillers: 0,
        fillersPer100: 0,
        i: 0,
        we: 0,
      },
      feedback: {
        mainFix: "Open with your result.",
        say: "",
        checks: [],
        worked: [],
        fixNext: [],
        improved: "",
        followUp: "",
      },
    };
    expect(s.addTake(q.id, base).n).toBe(1);
    expect(s.addTake(q.id, base).n).toBe(2);
    expect(s.takes(q.id).map((t) => t.n)).toEqual([1, 2]);
  });

  it("counts only takes recorded today by local date", () => {
    const s = createStore(localStorage);
    const q = s.addQuestion("general", "Q")!;
    const base = {
      transcript: "t",
      seconds: 0,
      metrics: {
        words: 0,
        seconds: 0,
        wpm: 0,
        fillers: 0,
        fillersPer100: 0,
        i: 0,
        we: 0,
      },
      feedback: {
        mainFix: "Open with your result.",
        say: "",
        checks: [],
        worked: [],
        fixNext: [],
        improved: "",
        followUp: "",
      },
    };
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date(2026, 5, 14, 23, 59));
      s.addTake(q.id, base);
      vi.setSystemTime(new Date(2026, 5, 15, 0, 1));
      expect(s.takesToday()).toBe(0);
      s.addTake(q.id, base);
      expect(s.takesToday()).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("deletes a folder with its questions and takes, but never General", () => {
    const s = createStore(localStorage);
    const f = s.addFolder({ company: "FPT", role: "Cloud" })!;
    const q = s.addQuestion(f.id, "Why FPT?")!;
    s.deleteFolder(f.id);
    s.deleteFolder("general");
    expect(s.folders()).toEqual([GENERAL]);
    expect(s.questions(f.id)).toEqual([]);
    expect(s.takes(q.id)).toEqual([]);
  });

  it("saves and clears storyId on a question across reloads", () => {
    const s = createStore(localStorage);
    const q = s.addQuestion("general", "Tell me about an outage")!;
    s.setStory(q.id, "s1");
    expect(createStore(localStorage).questions("general")[0].storyId).toBe("s1");
    s.setStory(q.id, undefined);
    expect(createStore(localStorage).questions("general")[0].storyId).toBeUndefined();
  });

  it("saves and clears storyTitle alongside storyId", () => {
    const s = createStore(localStorage);
    const q = s.addQuestion("general", "Tell me about an outage")!;
    s.setStory(q.id, "s1", "Redis outage");
    const saved = createStore(localStorage).questions("general")[0];
    expect(saved.storyId).toBe("s1");
    expect(saved.storyTitle).toBe("Redis outage");
    s.setStory(q.id, undefined);
    const cleared = createStore(localStorage).questions("general")[0];
    expect(cleared.storyId).toBeUndefined();
    expect(cleared.storyTitle).toBeUndefined();
  });

  it("loads old saved questions without storyId", () => {
    localStorage.setItem(
      "speakmate:drill:v1",
      JSON.stringify({
        profile: { resume: "Intern", updatedAt: "2026-01-01T00:00:00.000Z" },
        folders: [],
        questions: [{ id: "q1", folderId: "general", text: "Why Shopee?" }],
        takes: [],
      }),
    );
    const [q] = createStore(localStorage).questions("general");
    expect(q.text).toBe("Why Shopee?");
    expect(q.storyId).toBeUndefined();
  });
});
