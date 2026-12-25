import type { Audio, Recorder } from "./types";

// Records microphone audio with MediaRecorder (webm/opus, mp4 on older Safari).
export function browserRecorder(): Recorder {
  let rec: MediaRecorder | null = null;
  let stream: MediaStream | null = null;
  let chunks: Blob[] = [];
  let started = 0;

  const stopTracks = (s: MediaStream | null) => {
    s?.getTracks().forEach((t) => t.stop());
  };

  return {
    async start() {
      stopTracks(stream);
      stream = null;
      const nextStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = ["audio/webm;codecs=opus", "audio/mp4"].find((t) =>
        MediaRecorder.isTypeSupported(t),
      );
      let nextRec: MediaRecorder;
      try {
        nextRec = new MediaRecorder(nextStream, type ? { mimeType: type } : undefined);
      } catch (err) {
        stopTracks(nextStream);
        throw err;
      }
      stream = nextStream;
      rec = nextRec;
      chunks = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      rec.start();
      started = performance.now();
    },
    stop() {
      return new Promise<Audio>((resolve, reject) => {
        const r = rec;
        const s = stream;
        if (!r) return reject(new Error("Not recording"));
        r.onstop = () => {
          stopTracks(s);
          if (stream === s) stream = null;
          if (rec === r) rec = null;
          resolve({
            blob: new Blob(chunks, { type: r.mimeType }),
            seconds: (performance.now() - started) / 1000,
          });
        };
        r.stop();
      });
    },
  };
}
