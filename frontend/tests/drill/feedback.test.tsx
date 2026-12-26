import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FeedbackView } from "@/components/drill/FeedbackView";
import { LanguageProvider } from "@/context/LanguageContext";
import { metrics } from "@/lib/drill/metrics";
import type { Take } from "@/lib/drill/types";
import { feedback } from "./fixtures";

const take = (n: number, extra = {}, id = String(n)): Take => ({
  id,
  questionId: "q",
  n,
  transcript: "um I love Shopee",
  seconds: 0,
  metrics: metrics("", 0),
  feedback: feedback("Open with your result.", extra),
  createdAt: "2026-12-24",
});

function renderView(ui: React.ReactElement) {
  return render(<LanguageProvider>{ui}</LanguageProvider>);
}

describe("FeedbackView", () => {
  it("shows the parts in the agreed order", () => {
    renderView(<FeedbackView take={take(1)} actions={null} />);
    const names = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(names).toEqual([
      "Score",
      "Main fix",
      "Framework: CEL + STARR",
      "Against your sample",
      "What worked",
      "Fix next",
      "Delivery",
      "Improved answer",
      "Interviewer might ask",
    ]);
    expect(screen.queryByText(/pauses/i)).toBeNull();
  });

  it("hides the sample section when there is no sample", () => {
    renderView(<FeedbackView take={take(1, { againstSample: undefined })} actions={null} />);
    expect(screen.queryByRole("heading", { name: "Against your sample" })).toBeNull();
  });

  it("puts what changed right after the score on a later take", () => {
    renderView(<FeedbackView take={take(2)} previous={take(1)} actions={null} />);
    expect(screen.getAllByRole("heading", { level: 3 })[1]).toHaveTextContent("What changed");
    expect(screen.getByText(/Score 32% → 32%/)).toBeInTheDocument();
  });

  it("shows the score with points per framework part", () => {
    renderView(<FeedbackView take={take(1)} actions={null} />);
    expect(screen.getByText("32%")).toBeInTheDocument();
    expect(screen.getByLabelText("Claim: 10 of 15 points")).toBeInTheDocument();
    expect(screen.getByLabelText("Reflect: 0 of 10 points")).toBeInTheDocument();
  });

  it("names the best take, or says this one is the best", () => {
    const best = take(1, {}, "a");
    const { unmount } = renderView(<FeedbackView take={best} best={best} actions={null} />);
    expect(screen.getByText("Best so far")).toBeInTheDocument();
    unmount();
    renderView(<FeedbackView take={take(2)} best={best} actions={null} />);
    expect(screen.getByText("Best: 32% (take 1)")).toBeInTheDocument();
  });

  it("shows Vietnamese delivery rule lines when language is vi", async () => {
    localStorage.setItem("speakmate_language", "vi");
    renderView(<FeedbackView take={take(1)} actions={null} />);
    expect(await screen.findByText(/Tốc độ 120–180 từ\/phút/)).toBeInTheDocument();
    expect(screen.getByText(/Từ đệm từ 3 trở xuống trên 100 từ/)).toBeInTheDocument();
    expect(screen.getByText(/Dùng “I”, không dùng “we”/)).toBeInTheDocument();
  });
});
