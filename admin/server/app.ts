import { Hono } from 'hono';
import type { Db } from './store';
import { actionsView, chatsView, compsView, googleView, patchView, rivalsView, statusView, todayView, videosView, visitorsView, type Range } from './views';

/** `allow`: null = let in, otherwise why not. Checked on every address, pages included (worker/access.ts) */
export function createApp(opts: { db: (c: { env: unknown }) => Db; allow: (req: Request, env: unknown) => Promise<string | null> }) {
  const app = new Hono();
  app.use('*', async (c, next) => {
    const refused = await opts.allow(c.req.raw, c.env);
    if (refused) return c.text(refused, 403, { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' });
    await next();
    c.header('x-robots-tag', 'noindex, nofollow');
    c.header('referrer-policy', 'no-referrer');
    c.header('x-frame-options', 'DENY');
    if (c.req.path.startsWith('/api/')) c.header('cache-control', 'private, no-store');
  });
  const range = (q: string | undefined): Range => (q === '28' ? 28 : 7);
  const VIEWS = {
    today: (db: Db, now: number) => todayView(db, now),
    visitors: visitorsView, actions: actionsView, status: (db: Db, now: number) => statusView(db, now), comps: compsView,
    videos: (db: Db, now: number) => videosView(db, now), patch: (db: Db, now: number) => patchView(db, now), rivals: (db: Db, now: number) => rivalsView(db, now),
    chats: (db: Db, now: number) => chatsView(db, now), google: (db: Db, now: number) => googleView(db, now),
  };
  app.get('/api/:view', async (c) => {
    const name = c.req.param('view');
    if (!Object.hasOwn(VIEWS, name)) return c.json({ error: 'Không có trang này' }, 404);
    return c.json(await VIEWS[name as keyof typeof VIEWS](opts.db(c), Date.now(), range(c.req.query('days'))));
  });
  app.onError((e, c) => {
    console.error('[admin]', c.req.path, e);
    return c.json({ error: 'Trang này đang lỗi. Tải lại sau ít phút.' }, 500);
  });
  return app;
}
export type Views = {
  today: Awaited<ReturnType<typeof todayView>>;
  visitors: Awaited<ReturnType<typeof visitorsView>>;
  actions: Awaited<ReturnType<typeof actionsView>>;
  status: Awaited<ReturnType<typeof statusView>>;
  comps: Awaited<ReturnType<typeof compsView>>;
  videos: Awaited<ReturnType<typeof videosView>>;
  patch: Awaited<ReturnType<typeof patchView>>;
  rivals: Awaited<ReturnType<typeof rivalsView>>;
  chats: Awaited<ReturnType<typeof chatsView>>;
  google: Awaited<ReturnType<typeof googleView>>;
};
