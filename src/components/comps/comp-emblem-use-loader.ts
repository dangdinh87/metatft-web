/**
 * The chunk of the Trang bị tab's "Ấn hay ghép" block (comp-emblem-use.tsx: its emblem rules and finder stay out of
 * the home page's first bundle). The drawer starts loading it when it opens, while its first tab is up, so the Trang
 * bị tab draws the block with the rest instead of pushing "Đi chợ" and the lists under it down when the chunk lands
 * (first open of a session, 22/12/2026). Once loaded, the panel renders the component itself, without a Suspense pass.
 */
import type { ComponentType } from 'react';
import type { CompEmblemUseProps } from './comp-emblem-use';

let loaded: ComponentType<CompEmblemUseProps> | undefined;
let loading: Promise<{ default: ComponentType<CompEmblemUseProps> }> | undefined;

export function loadCompEmblemUse(): Promise<{ default: ComponentType<CompEmblemUseProps> }> {
  loading ??= import('./comp-emblem-use').then((module) => {
    loaded = module.default;
    return module;
  });
  // A failed load (offline, a chunk gone after a deploy) may be tried again
  loading.catch(() => {
    loading = undefined;
  });
  return loading;
}

/** The block's component once its chunk has loaded, else undefined */
export function loadedCompEmblemUse(): ComponentType<CompEmblemUseProps> | undefined {
  return loaded;
}
