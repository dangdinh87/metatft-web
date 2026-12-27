// Module shapes the Worker bundle relies on but has no types for.

/** Wrangler bundles .wasm imports as a compiled WebAssembly.Module. */
declare module '*.wasm' {
  const wasmModule: WebAssembly.Module;
  export default wasmModule;
}

// renderOgCard.ts reads its wasm, fonts and icons from disk only under the Node dev server (dynamic import,
// never reached in the Worker). Minimal shapes so the Worker typecheck passes without @types/node.
declare module 'node:fs' {
  export const promises: { readFile(path: string): Promise<Uint8Array> };
  export function readFileSync(path: string): Uint8Array;
  export function existsSync(path: string): boolean;
}
declare module 'node:path' {
  export function resolve(...parts: string[]): string;
  export function join(...parts: string[]): string;
  export function dirname(path: string): string;
}
