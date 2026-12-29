import { keepPreviousData, QueryClient, useQuery } from '@tanstack/react-query';
import type { Range, Views } from './types';

export const client = new QueryClient({
  defaultOptions: { queries: { staleTime: 60_000, refetchInterval: 120_000, refetchOnWindowFocus: true, retry: 1, placeholderData: keepPreviousData } },
});

async function read<T>(path: string): Promise<T> {
  const res = await fetch(path);
  if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? 'Không mở được số liệu. Kiểm tra mạng rồi thử lại.');
  return (await res.json()) as T;
}
const options = <K extends keyof Views>(view: K, days?: Range) => ({ queryKey: [view, days ?? 0], queryFn: () => read<Views[K]>(`/api/${view}${days ? `?days=${days}` : ''}`) });
export const useView = <K extends keyof Views>(view: K, days?: Range) => useQuery(options(view, days));
/** Called when the pointer reaches a menu item: the page is there by the time it is clicked */
export const warm = (view: keyof Views) => void client.prefetchQuery(options(view, ['visitors', 'comps'].includes(view) ? 7 : undefined));
