/** The build with the large model: the package's small file leaves most of a keyboard in. */
declare module "@jitsi/rnnoise-wasm/dist/rnnoise-sync.js" {
  export default function createRNNoise(): {
    HEAPF32: Float32Array;
    _malloc(bytes: number): number;
    /** `model` 0 is the one it was built with. */
    _rnnoise_create(model: number): number;
    _rnnoise_process_frame(state: number, output: number, input: number): number;
  };
}
