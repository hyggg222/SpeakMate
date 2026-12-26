"use client";

import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import dynamic from "next/dynamic";
import Sidebar from "@/components/dashboard/Sidebar";
import Topbar from "@/components/dashboard/Topbar";
import type { Deps } from "@/lib/drill/types";
import { apiClient } from "@/lib/apiClient";
import { readPdf } from "@/lib/drill/pdf";
import { browserRecorder } from "@/lib/drill/recorder";
import { createClient } from "@/lib/supabase/client";

const DrillApp = dynamic(() => import("@/components/drill/DrillApp").then((m) => m.DrillApp), {
  ssr: false,
});

const deps: Deps = {
  recorder: browserRecorder(),
  transcribe: async (audio) => ({ transcript: await apiClient.drillTranscribe(audio.blob) }),
  review: (input) => apiClient.drillReview(input),
  readPdf,
  listStories: async () => {
    const { data } = await apiClient.listStories({ limit: 100 });
    return data.map((s) => ({ id: s.id, title: s.title }));
  },
  compareStory: (storyId, transcript) => apiClient.compareWithStoryBank(storyId, null, transcript),
  loadState: async () => {
    const { data, userId } = await apiClient.drillGetState();
    return { data, userId };
  },
  saveState: async (data, ownerId) => {
    await apiClient.drillSaveState(data, ownerId);
  },
  onSignIn: (cb) => {
    const { data } = createClient().auth.onAuthStateChange(
      (event: AuthChangeEvent, session: Session | null) => {
        if (session && (event === "SIGNED_IN" || event === "INITIAL_SESSION")) {
          cb();
        }
      },
    );
    return () => data.subscription.unsubscribe();
  },
};

export default function InterviewPage() {
  return (
    <div
      className="flex h-screen overflow-hidden font-sans"
      style={{ backgroundColor: "var(--background)" }}
    >
      <Sidebar />
      <main className="flex flex-col flex-1 min-h-0 overflow-hidden">
        <Topbar />
        <section className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-[5%] xl:px-[12%] py-8 bg-[#f8fafc]">
          <div className="max-w-5xl mx-auto">
            <DrillApp deps={deps} />
          </div>
        </section>
      </main>
    </div>
  );
}
