// Claude Code on the Max plan (`claude -p`) as the article model for Node scripts: no API bill, only the plan's usage
// window. Plain text in, plain text out: no tools, no MCP, no skills, no settings, no saved session. ANTHROPIC_* are
// removed from the child's env so a proxy/API key in the shell can never turn this into a paid API call.
import { spawn } from 'node:child_process';
import type { ArticleLocalLlm } from '../../src/lib/articles/article-llm';

const ARGS = (model: string, system: string) => [
  '-p', '--output-format', 'json', '--model', model, '--system-prompt', system,
  '--tools', '', '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}',
  '--no-session-persistence', '--disable-slash-commands', '--setting-sources', '',
];
/** A long article chunk can take a few minutes; never less than this, whatever the caller asked of an HTTP model. */
const MIN_TIMEOUT_MS = 600_000;

export function claudeCliLlm(model = 'sonnet'): ArticleLocalLlm {
  return {
    name: `claude:${model}`,
    call: (system, user, opts) =>
      new Promise((resolve, reject) => {
        const env = { ...process.env };
        for (const k of Object.keys(env)) if (k.startsWith('ANTHROPIC_')) delete env[k];
        const child = spawn('claude', ARGS(model, system), { env, stdio: ['pipe', 'pipe', 'pipe'] });
        let out = '';
        let err = '';
        let settled = false;
        const finish = (error?: string, text?: string) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (child.exitCode === null) child.kill('SIGTERM');
          if (error) reject(new Error(error));
          else resolve(text!);
        };
        const timer = setTimeout(() => finish('timeout'), Math.max(opts.timeoutMs ?? 0, MIN_TIMEOUT_MS));
        child.stdout.on('data', (b) => (out += b));
        child.stderr.on('data', (b) => (err += b));
        child.stdin.on('error', () => {});
        child.on('error', (e) => finish(`cannot start claude (${e.message})`));
        child.on('close', (code) => {
          try {
            const r = JSON.parse(out) as { is_error?: boolean; result?: unknown };
            // Usage window full / not logged in come back as is_error with the reason in `result`
            if (code !== 0 || r.is_error || typeof r.result !== 'string' || !r.result.trim()) {
              return finish(`exit ${code}: ${String(r.result ?? '').slice(0, 200) || 'no answer'}`);
            }
            finish(undefined, r.result.trim());
          } catch {
            finish(`exit ${code}: ${(err || out).trim().slice(0, 200) || 'no answer'}`);
          }
        });
        child.stdin.end(user);
      }),
  };
}
