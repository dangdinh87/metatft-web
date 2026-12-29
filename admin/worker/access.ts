/**
 * The second lock. Cloudflare Access asks for the sign-in before a request gets here and adds a signed token; this
 * checks the signature, the audience and the address, so a request that found a way around the first lock is refused.
 */
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';

export interface AccessConfig {
  team?: string;
  audience?: string;
  owner?: string;
}
const keys = new Map<string, JWTVerifyGetKey>();

export async function refuse(req: Request, cfg: AccessConfig, keySet?: JWTVerifyGetKey): Promise<string | null> {
  if (!cfg.team || !cfg.audience || !cfg.owner) return 'Trang quản trị chưa cài đăng nhập.';
  const token = req.headers.get('cf-access-jwt-assertion');
  if (!token) return 'Cần đăng nhập.';
  const issuer = `https://${cfg.team}`;
  if (!keySet && !keys.has(issuer)) keys.set(issuer, createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`)));
  try {
    const { payload } = await jwtVerify(token, keySet ?? keys.get(issuer)!, { issuer, audience: cfg.audience });
    return String(payload.email ?? '').toLowerCase() === cfg.owner.trim().toLowerCase() ? null : 'Tài khoản này không được vào.';
  } catch {
    return 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Tải lại trang để đăng nhập lại.';
  }
}
