// Runs RNNoise in the browser's audio thread, on 10 ms of sound at a time.

import createRNNoise from "@jitsi/rnnoise-wasm/dist/rnnoise-sync.js";

declare function registerProcessor(name: string, processor: typeof AudioWorkletProcessor): void;
declare class AudioWorkletProcessor {}

const FRAME = 480;
/** RNNoise reads samples as 16 bit numbers. */
const SCALE = 32768;

class Denoiser extends AudioWorkletProcessor {
  private readonly rnnoise = createRNNoise();
  private readonly state = this.rnnoise._rnnoise_create(0);
  private readonly frame = this.rnnoise._malloc(FRAME * 4);
  private readonly samples = this.rnnoise.HEAPF32.subarray(this.frame / 4, this.frame / 4 + FRAME);
  private at = 0;

  /** Gives back what came in one frame ago, cleaned. */
  process([input]: Float32Array[][], [output]: Float32Array[][]): boolean {
    const heard = input?.[0];
    const said = output![0]!;
    for (let index = 0; index < said.length; index++) {
      said[index] = this.samples[this.at]! / SCALE;
      this.samples[this.at++] = (heard?.[index] ?? 0) * SCALE;
      if (this.at < FRAME) continue;
      this.rnnoise._rnnoise_process_frame(this.state, this.frame, this.frame);
      this.at = 0;
    }
    return true;
  }
}

registerProcessor("denoiser", Denoiser);
