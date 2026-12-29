import { createApp } from '../server/app';
import { collectDue } from '../server/collect';
import type { SiteDb } from '../server/site';
import type { Db } from '../server/store';
import { refuse } from './access';

interface Env {
  DB: D1Database;
  SITE_DB: D1Database;
  ASSETS: Fetcher;
  CF_API_TOKEN: string;
  CF_ACCOUNT_ID: string;
  ACCESS_TEAM?: string;
  ACCESS_AUD?: string;
  OWNER_EMAIL?: string;
}

const own = (d1: D1Database): Db => ({
  all: async <T,>(sql: string, params: unknown[] = []) => (await d1.prepare(sql).bind(...params).all<T>()).results,
  batch: async (statements) => void (await d1.batch(statements.map(([sql, params]) => d1.prepare(sql).bind(...params)))),
});
const site = (d1: D1Database): SiteDb => ({
  all: async <T,>(sql: string, params: unknown[] = []) => {
    if (!/^\s*SELECT\b/i.test(sql)) throw new Error('Chỉ được đọc cơ sở dữ liệu của web');
    return (await d1.prepare(sql).bind(...params).all<T>()).results;
  },
});

const app = createApp({
  db: (c) => own((c.env as Env).DB),
  allow: (req, env) => {
    const e = env as Env;
    return refuse(req, { team: e.ACCESS_TEAM, audience: e.ACCESS_AUD, owner: e.OWNER_EMAIL });
  },
});
app.get('*', (c) => (c.env as Env).ASSETS.fetch(c.req.raw));

export default {
  fetch: (req: Request, env: Env, ctx: ExecutionContext) => app.fetch(req, env, ctx),
  scheduled: (_event: ScheduledController, env: Env, ctx: ExecutionContext) =>
    ctx.waitUntil(collectDue({ db: own(env.DB), site: site(env.SITE_DB), cf: { token: env.CF_API_TOKEN, account: env.CF_ACCOUNT_ID } }).then((done) => console.log('[admin] đọc:', done.join(', ')))),
} satisfies ExportedHandler<Env>;
