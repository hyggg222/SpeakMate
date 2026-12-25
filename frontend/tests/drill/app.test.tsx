import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DrillApp } from "@/components/drill/DrillApp";
import { Answer } from "@/components/drill/Answer";
import { LanguageProvider } from "@/context/LanguageContext";
import { fakes } from "./fixtures";

function renderApp(deps: ReturnType<typeof fakes>) {
  return render(
    <LanguageProvider>
      <DrillApp deps={deps} />
    </LanguageProvider>,
  );
}

async function saveResume(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Resume"), "Intern, built a React dashboard");
  await user.click(screen.getByRole("button", { name: "Save resume" }));
}

async function addJobQuestion(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Company"), "Shopee");
  await user.type(screen.getByLabelText("Role"), "Backend intern");
  await user.type(screen.getByLabelText("Job description (optional)"), "Go and Kafka");
  await user.click(screen.getByRole("button", { name: "Create folder" }));
  await user.type(screen.getByLabelText("Question"), "Why Shopee?");
  await user.type(screen.getByLabelText("Sample answer (optional)"), "SECRET SAMPLE");
  await user.click(screen.getByRole("button", { name: "Add question" }));
}

async function recordAndReview(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Record" }));
  await user.click(screen.getByRole("button", { name: "Stop" }));
  await screen.findByRole("heading", { name: "Check transcript" });
  await user.click(screen.getByRole("button", { name: "Get feedback" }));
}

describe("DrillApp", () => {
  it("asks for the resume once, then remembers it", async () => {
    const user = userEvent.setup();
    const { unmount } = renderApp(fakes());
    expect(screen.getByRole("heading", { name: "Profile" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Library" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Save resume" }));
    expect(screen.getByText("Paste your resume first")).toBeInTheDocument();
    await saveResume(user);
    expect(screen.getByRole("heading", { name: "Library" })).toBeInTheDocument();
    unmount();
    renderApp(fakes());
    expect(screen.getByRole("heading", { name: "Library" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Profile" }));
    expect(screen.getByLabelText("Resume")).toHaveValue("Intern, built a React dashboard");
  });

  it("reads the resume from an uploaded PDF", async () => {
    const user = userEvent.setup();
    const deps = fakes();
    renderApp(deps);
    const pdf = new File(["%PDF"], "cv.pdf", { type: "application/pdf" });
    await user.upload(screen.getByLabelText("Resume PDF"), pdf);
    await waitFor(() => expect(screen.getByLabelText("Resume")).toHaveValue("Text of cv.pdf"));
    await user.click(screen.getByRole("button", { name: "Save resume" }));
    await user.click(screen.getByRole("button", { name: "Profile" }));
    expect(screen.getByText("Saved from cv.pdf")).toBeInTheDocument();
  });

  it("explains a PDF with no text", async () => {
    const user = userEvent.setup();
    const deps = fakes();
    deps.readPdf.mockResolvedValueOnce("  ");
    renderApp(deps);
    await user.upload(
      screen.getByLabelText("Resume PDF"),
      new File(["%PDF"], "scan.pdf", { type: "application/pdf" }),
    );
    expect(await screen.findByText(/no text/)).toBeInTheDocument();
  });

  it("explains a PDF it cannot read", async () => {
    const user = userEvent.setup();
    const deps = fakes();
    deps.readPdf.mockRejectedValueOnce(new Error("bad"));
    renderApp(deps);
    await user.upload(
      screen.getByLabelText("Resume PDF"),
      new File(["x"], "cv.pdf", { type: "application/pdf" }),
    );
    expect(await screen.findByText(/Could not read this PDF/)).toBeInTheDocument();
  });

  it("runs one question through two takes", async () => {
    const user = userEvent.setup();
    const deps = fakes();
    renderApp(deps);
    await saveResume(user);
    await addJobQuestion(user);
    expect(screen.getByText("not practised yet")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Practise: Why Shopee?" }));
    expect(screen.getByRole("heading", { name: "Answer · take 1" })).toBeInTheDocument();
    expect(screen.getByText("Why Shopee?")).toBeInTheDocument();
    expect(screen.getByText(/say what you did, not what the team did/i)).toBeInTheDocument();
    const plan = screen.getByRole("region", { name: "Answer plan" });
    expect(within(plan).getByText(/One-sentence direct answer/)).toBeInTheDocument();
    expect(within(plan).getByText(/Why it matters for this role/)).toBeInTheDocument();
    expect(screen.queryByText("SECRET SAMPLE")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Record" }));
    await user.click(screen.getByRole("button", { name: "Stop" }));
    const box = await screen.findByLabelText("Transcript");
    expect(box).toHaveValue("um I like Shopee");
    await user.clear(box);
    await user.type(box, "um I love Shopee");
    await user.click(screen.getByRole("button", { name: "Get feedback" }));

    expect(await screen.findByRole("heading", { name: "Feedback · take 1" })).toBeInTheDocument();
    expect(deps.review).toHaveBeenCalledWith(
      expect.objectContaining({
        question: "Why Shopee?",
        transcript: "um I love Shopee",
        sample: "SECRET SAMPLE",
        jobDescription: "Go and Kafka",
        resume: "Intern, built a React dashboard",
      }),
    );
    expect(screen.getByText("Open with your result.")).toBeInTheDocument();
    expect(screen.getByText(/“I love Shopee”/)).toBeInTheDocument();
    expect(screen.queryByText(/made up words never said/)).toBeNull();
    expect(screen.getByText("47%")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(screen.getByRole("heading", { name: "Answer · take 2" })).toBeInTheDocument();
    expect(screen.getByText(/Main fix: Open with your result\./)).toBeInTheDocument();

    await recordAndReview(user);
    expect(await screen.findByRole("heading", { name: "Feedback · take 2" })).toBeInTheDocument();
    expect(deps.review).toHaveBeenLastCalledWith(
      expect.objectContaining({
        previousMainFix: "Open with your result.",
      }),
    );
    expect(screen.getByRole("heading", { name: "What changed" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(screen.getByText("Best: 47% (take 1)")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Next question in folder" }));
    const item = screen.getByText("Why Shopee?").closest("li")!;
    expect(
      within(item).getByText("Best 47% · 2 takes · last main fix: Say I, not we."),
    ).toBeInTheDocument();
    expect(screen.getByText("0 of 1 ready (70%+)")).toBeInTheDocument();
    expect(within(item).getByText("Scores by take: 47% → 47%")).toBeInTheDocument();
    expect(screen.getByText("2 takes today")).toBeInTheDocument();
  });

  it("records with the Space key and moves between questions in a folder", async () => {
    const user = userEvent.setup();
    renderApp(fakes());
    await saveResume(user);
    for (const q of ["First question", "Second question"]) {
      await user.type(screen.getByLabelText("Question"), q);
      await user.click(screen.getByRole("button", { name: "Add question" }));
    }
    await user.click(screen.getByRole("button", { name: "Practise: First question" }));
    const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(crumbs).getByText("General")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous question" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Next question" }));
    expect(screen.getByText("Second question")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next question" })).toBeDisabled();

    await user.keyboard(" ");
    expect(await screen.findByRole("button", { name: "Stop" })).toBeInTheDocument();
    await user.keyboard(" ");
    expect(await screen.findByRole("heading", { name: "Check transcript" })).toBeInTheDocument();
  });

  it("keeps the highest score as the best take", async () => {
    const user = userEvent.setup();
    const strong = (["Claim", "Situation", "Action", "Result", "Reflect", "Link"] as const).map(
      (name) => ({ name, level: 4 as const, note: "" }),
    );
    renderApp(fakes(["Open with your result."], [{}, { checks: strong }, {}]));
    await saveResume(user);
    await addJobQuestion(user);
    await user.click(screen.getByRole("button", { name: "Practise: Why Shopee?" }));
    await recordAndReview(user);
    await user.click(await screen.findByRole("button", { name: "Try again" }));
    await recordAndReview(user);
    expect(await screen.findByText("95%")).toBeInTheDocument();
    expect(screen.getByText("Best so far")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await recordAndReview(user);
    expect(await screen.findByText("Best: 95% (take 2)")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Next question in folder" }));
    expect(screen.getByText(/^Best 95% · 3 takes/)).toBeInTheDocument();
    expect(screen.getByText("1 of 1 ready (70%+)")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "View best take: Why Shopee?" }));
    expect(screen.getByRole("heading", { name: "Feedback · take 2" })).toBeInTheDocument();
  });

  it("offers a third take when the main fix stays the same", async () => {
    const user = userEvent.setup();
    renderApp(fakes(["Open with your result."]));
    await saveResume(user);
    await addJobQuestion(user);
    await user.click(screen.getByRole("button", { name: "Practise: Why Shopee?" }));
    await recordAndReview(user);
    await user.click(await screen.findByRole("button", { name: "Try again" }));
    await recordAndReview(user);
    await screen.findByRole("heading", { name: "Feedback · take 2" });
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("explains a blocked microphone", async () => {
    const user = userEvent.setup();
    const deps = fakes();
    deps.recorder.start.mockRejectedValueOnce(new DOMException("no", "NotAllowedError"));
    renderApp(deps);
    await saveResume(user);
    await user.type(screen.getByLabelText("Question"), "Tell me about yourself");
    await user.click(screen.getByRole("button", { name: "Add question" }));
    await user.click(screen.getByRole("button", { name: "Practise: Tell me about yourself" }));
    await user.click(screen.getByRole("button", { name: "Record" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Microphone blocked/);
    expect(screen.getByRole("button", { name: "Record" })).toBeInTheDocument();
  });

  it("keeps the audio when transcription fails", async () => {
    const user = userEvent.setup();
    const deps = fakes();
    deps.transcribe.mockRejectedValueOnce(new Error("down"));
    renderApp(deps);
    await saveResume(user);
    await user.type(screen.getByLabelText("Question"), "Tell me about yourself");
    await user.click(screen.getByRole("button", { name: "Add question" }));
    await user.click(screen.getByRole("button", { name: "Practise: Tell me about yourself" }));
    await user.click(screen.getByRole("button", { name: "Record" }));
    await user.click(screen.getByRole("button", { name: "Stop" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Transcription failed/);
    expect(screen.getByRole("button", { name: "Record again" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByLabelText("Transcript")).toHaveValue("um I like Shopee");
    expect(deps.recorder.stop).toHaveBeenCalledTimes(1);
  });

  it("shows transcription failure with Retry and Record again for no speech", async () => {
    const user = userEvent.setup();
    const deps = fakes();
    deps.transcribe.mockRejectedValueOnce(new Error("No speech recognised"));
    renderApp(deps);
    await saveResume(user);
    await user.type(screen.getByLabelText("Question"), "Tell me about yourself");
    await user.click(screen.getByRole("button", { name: "Add question" }));
    await user.click(screen.getByRole("button", { name: "Practise: Tell me about yourself" }));
    await user.click(screen.getByRole("button", { name: "Record" }));
    await user.click(screen.getByRole("button", { name: "Stop" }));
    expect(await screen.findByText(/Transcription failed/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Record again" })).toBeInTheDocument();
  });

  it("retries review with the same transcript when feedback fails", async () => {
    const user = userEvent.setup();
    const deps = fakes();
    deps.review.mockRejectedValueOnce(new Error("down"));
    renderApp(deps);
    await saveResume(user);
    await user.type(screen.getByLabelText("Question"), "Why Shopee?");
    await user.click(screen.getByRole("button", { name: "Add question" }));
    await user.click(screen.getByRole("button", { name: "Practise: Why Shopee?" }));
    await user.click(screen.getByRole("button", { name: "Record" }));
    await user.click(screen.getByRole("button", { name: "Stop" }));
    const box = await screen.findByLabelText("Transcript");
    await user.clear(box);
    await user.type(box, "um I love Shopee");
    await user.click(screen.getByRole("button", { name: "Get feedback" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/Feedback failed/);
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("heading", { name: "Feedback · take 1" })).toBeInTheDocument();
    expect(deps.transcribe).toHaveBeenCalledTimes(1);
    expect(deps.review).toHaveBeenCalledTimes(2);
    expect(deps.review).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ transcript: "um I love Shopee" }),
    );
  });

  it("deletes a folder only after confirming", async () => {
    const user = userEvent.setup();
    renderApp(fakes());
    await saveResume(user);
    await addJobQuestion(user);
    await user.click(screen.getByRole("button", { name: "Delete folder" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("button", { name: "Shopee · Backend intern" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Delete folder" }));
    await user.click(screen.getByRole("button", { name: "Yes, delete" }));
    expect(screen.queryByRole("button", { name: "Shopee · Backend intern" })).toBeNull();
  });

  it("shows Vietnamese answer plan cues and opener when language is vi", async () => {
    const user = userEvent.setup();
    localStorage.setItem("speakmate_language", "vi");
    render(
      <LanguageProvider>
        <Answer
          question="Tại sao bạn chọn Shopee?"
          folder="Shopee"
          n={1}
          recorder={fakes().recorder}
          onDone={() => {}}
          onBack={() => {}}
        />
      </LanguageProvider>,
    );
    expect(
      await screen.findByText(/Một câu trả lời trực tiếp, ý chính ngắn gọn/),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Dừng một nhịp, nhắc lại câu hỏi theo cách của bạn rồi hãy trả lời."),
    ).toBeInTheDocument();
    expect(screen.getByText(/Trả lời bằng tiếng Anh/)).toBeInTheDocument();
    await user.click(screen.getByText("Câu mở gợi ý"));
    expect(screen.getByText(/^Claim:/)).toBeInTheDocument();
  });

  it("stops the recorder on unmount while recording and disables top nav", async () => {
    const user = userEvent.setup();
    const deps = fakes();
    const { unmount } = renderApp(deps);
    await saveResume(user);
    await user.type(screen.getByLabelText("Question"), "Tell me about yourself");
    await user.click(screen.getByRole("button", { name: "Add question" }));
    await user.click(screen.getByRole("button", { name: "Practise: Tell me about yourself" }));
    await user.click(screen.getByRole("button", { name: "Record" }));
    await screen.findByRole("button", { name: "Stop" });
    for (const btn of screen.getAllByRole("button", { name: "Library" })) {
      expect(btn).toBeDisabled();
    }
    expect(screen.getByRole("button", { name: "Profile" })).toBeDisabled();
    unmount();
    expect(deps.recorder.stop).toHaveBeenCalledTimes(1);
  });

  it("ignores repeated start calls while recorder.start is pending", async () => {
    const user = userEvent.setup();
    const deps = fakes();
    let resolveStart: (() => void) | undefined;
    deps.recorder.start.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          resolveStart = resolve;
        }),
    );
    render(
      <LanguageProvider>
        <Answer
          question="Why Shopee?"
          folder="Shopee"
          n={1}
          recorder={deps.recorder}
          onDone={() => {}}
          onBack={() => {}}
        />
      </LanguageProvider>,
    );
    const recordBtn = screen.getByRole("button", { name: "Record" });
    await user.click(recordBtn);
    await user.click(recordBtn);
    expect(deps.recorder.start).toHaveBeenCalledTimes(1);
    resolveStart?.();
    await screen.findByRole("button", { name: "Stop" });
  });

  it("ignores repeated Space keydown events", () => {
    const deps = fakes();
    render(
      <LanguageProvider>
        <Answer
          question="Why Shopee?"
          folder="Shopee"
          n={1}
          recorder={deps.recorder}
          onDone={() => {}}
          onBack={() => {}}
        />
      </LanguageProvider>,
    );
    fireEvent.keyDown(document.body, { code: "Space", key: " ", repeat: true });
    expect(deps.recorder.start).not.toHaveBeenCalled();
  });

  it("shortens an overly long PDF resume to 20000 characters with a notice", async () => {
    const user = userEvent.setup();
    const deps = fakes();
    deps.readPdf.mockResolvedValueOnce("a".repeat(25000));
    renderApp(deps);
    await user.upload(
      screen.getByLabelText("Resume PDF"),
      new File(["%PDF"], "long.pdf", { type: "application/pdf" }),
    );
    await waitFor(() =>
      expect((screen.getByLabelText("Resume") as HTMLTextAreaElement).value).toHaveLength(20000),
    );
    expect(screen.getByText(/first 20,000/i)).toBeInTheDocument();
  });

  it("truncates previousMainFix to 500 characters before calling review", async () => {
    const user = userEvent.setup();
    const longFix = "x".repeat(700);
    const deps = fakes([longFix, "Say I, not we."]);
    renderApp(deps);
    await saveResume(user);
    await addJobQuestion(user);
    await user.click(screen.getByRole("button", { name: "Practise: Why Shopee?" }));
    await recordAndReview(user);
    await user.click(await screen.findByRole("button", { name: "Try again" }));
    await recordAndReview(user);
    await screen.findByRole("heading", { name: "Feedback · take 2" });
    const secondCall = (deps.review as ReturnType<typeof vi.fn>).mock.calls[1][0];
    expect(secondCall.previousMainFix).toHaveLength(500);
  });
});
