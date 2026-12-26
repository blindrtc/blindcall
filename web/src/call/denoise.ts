import denoiserUrl from "@/call/denoiser?worker&url";

/** The only rate RNNoise knows. */
const RATE = 48_000;

/**
 * `microphone` without its noise. The track it returns stands for the
 * microphone: stopping it stops both, and it ends when the microphone does.
 */
export async function denoise(microphone: MediaStreamTrack): Promise<MediaStreamTrack> {
  const context = new AudioContext({ sampleRate: RATE, latencyHint: "interactive" });
  try {
    await context.audioWorklet.addModule(denoiserUrl);
    const denoiser = new AudioWorkletNode(context, "denoiser", {
      channelCount: 1,
      channelCountMode: "explicit",
      outputChannelCount: [1],
    });
    const output = context.createMediaStreamDestination();
    context.createMediaStreamSource(new MediaStream([microphone])).connect(denoiser).connect(output);
    void context.resume();

    const clean = output.stream.getAudioTracks()[0]!;
    const stop = clean.stop.bind(clean);
    clean.stop = () => {
      stop();
      microphone.stop();
      void context.close();
    };
    microphone.addEventListener("ended", () => {
      clean.stop();
      clean.dispatchEvent(new Event("ended"));
    });
    return clean;
  } catch (error) {
    void context.close();
    throw error;
  }
}
