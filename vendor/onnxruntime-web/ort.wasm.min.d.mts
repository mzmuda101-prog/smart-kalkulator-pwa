// Biblioteki z zewnątrz nie sprawdzamy: ten opis zastępuje dla TypeScriptu jej plik .mjs (tylko to, czego używa skaner).
export const env: { logLevel: string; wasm: { numThreads?: number; wasmPaths?: string } };
export class Tensor {
  constructor(type: 'float32', data: Float32Array, dims: readonly number[]);
  constructor(type: 'int64', data: BigInt64Array, dims: readonly number[]);
  constructor(type: 'bool', data: readonly boolean[], dims: readonly number[]);
  readonly data: Float32Array;
  readonly dims: readonly number[];
}
export interface Session {
  readonly inputNames: readonly string[];
  readonly outputNames: readonly string[];
  run(feeds: Record<string, Tensor>): Promise<Record<string, Tensor>>;
}
export const InferenceSession: {
  create(model: Uint8Array | ArrayBuffer, options?: Record<string, unknown>): Promise<Session>;
};
