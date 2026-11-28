// Module shapes the Worker bundle relies on but has no types for.

/** Wrangler bundles .wasm imports as a compiled WebAssembly.Module. */
declare module '*.wasm' {
  const wasmModule: WebAssembly.Module;
  export default wasmModule;
}

// renderOgCard.ts reads the font file from disk only under the Node dev server (dynamic import,
// never reached in the Worker). Minimal shapes so the Worker typecheck passes without @types/node.
declare module 'node:fs' {
  export const promises: { readFile(path: string): Promise<Uint8Array> };
  export function readFileSync(path: string): Uint8Array;
}
declare module 'node:path' {
  export function resolve(...parts: string[]): string;
  export function join(...parts: string[]): string;
}
