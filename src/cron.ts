export interface WasmExports {
  memory: WebAssembly.Memory;
  malloc: (size: number) => number;
  free: (ptr: number) => void;
  createCron: () => number;
  freeCron: (handle: number) => void;
  addSpec: (handle: number, ptr: number, len: number) => number;
  cronNext: (handle: number, unixSec: bigint) => bigint;
  cronPrev: (handle: number, unixSec: bigint) => bigint;
  cronNextN: (handle: number, unixSec: bigint, n: number, index: number) => bigint;
  cronPrevN: (handle: number, unixSec: bigint, n: number, index: number) => bigint;
}

let wasmExports: WasmExports | null = null;

export function setWasmExports(exports: WasmExports): void {
  wasmExports = exports;
}

export function getWasmExports(): WasmExports {
  if (!wasmExports) {
    throw new Error("WASM not initialized. Call init() first.");
  }
  return wasmExports;
}

export function isInitialized(): boolean {
  return wasmExports !== null;
}

const registry = new FinalizationRegistry<number>((handle) => {
  getWasmExports().freeCron(handle);
});

function addSpec(handle: number, spec: string): void {
  const exports = getWasmExports();
  const encoded = new TextEncoder().encode(spec);
  const ptr = exports.malloc(encoded.length);
  try {
    new Uint8Array(exports.memory.buffer).set(encoded, ptr);
    if (exports.addSpec(handle, ptr, encoded.length) === 0) {
      throw new Error(`Invalid cron spec: ${spec}`);
    }
  } finally {
    exports.free(ptr);
  }
}

export class Cron {
  private handle: number;

  constructor(specs: string | string[]) {
    this.handle = getWasmExports().createCron();
    registry.register(this, this.handle);

    const specList = Array.isArray(specs) ? specs : [specs];
    for (const spec of specList) {
      addSpec(this.handle, spec);
    }
  }

  add(spec: string): this {
    addSpec(this.handle, spec);
    return this;
  }

  next(time: Date = new Date()): Date {
    const unix = Math.floor(time.getTime() / 1000);
    const nextUnix = getWasmExports().cronNext(this.handle, BigInt(unix));
    return new Date(Number(nextUnix) * 1000);
  }

  prev(time: Date = new Date()): Date {
    const unix = Math.floor(time.getTime() / 1000);
    const prevUnix = getWasmExports().cronPrev(this.handle, BigInt(unix));
    return new Date(Number(prevUnix) * 1000);
  }

  nextN(n: number, time: Date = new Date()): Date[] {
    const unix = Math.floor(time.getTime() / 1000);
    const exports = getWasmExports();
    return Array.from({ length: n }, (_, i) =>
      new Date(Number(exports.cronNextN(this.handle, BigInt(unix), n, i)) * 1000)
    );
  }

  prevN(n: number, time: Date = new Date()): Date[] {
    const unix = Math.floor(time.getTime() / 1000);
    const exports = getWasmExports();
    return Array.from({ length: n }, (_, i) =>
      new Date(Number(exports.cronPrevN(this.handle, BigInt(unix), n, i)) * 1000)
    );
  }
}
