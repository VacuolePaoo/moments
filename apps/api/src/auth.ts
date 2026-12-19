import {
  timingSafeEqual,
  randomBytes,
  createHash,
  createHmac,
} from "node:crypto";
import type { Context, MiddlewareHandler } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { ApiError } from "./lib/errors";
import type { AppEnv, TokenVerifier } from "./types";

type RequestContext = Context<AppEnv>;
type Credentials = { salt: string; password_hash: string };
const cookieName = "__Host-moments";
const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const same = (a: string, b: string) =>
  timingSafeEqual(Buffer.from(hash(a)), Buffer.from(hash(b)));

function configuredKey(env: AppEnv["Bindings"]) {
  const key = env.AUTH_SECRET;
  return key && key.trim().length >= 32 && key.length <= 256 ? key : null;
}

function secret(c: RequestContext) {
  const key = configuredKey(c.env);
  if (!key) {
    throw new ApiError(
      503,
      "AUTH_NOT_CONFIGURED",
      "请先在 Worker 中配置 AUTH_SECRET。",
    );
  }
  return key;
}

// Client and Worker use separate domains for the public salt, bootstrap proof and verifier.
function publicSalt(key: string) {
  return createHmac("sha256", key).update("moments:pbkdf2:v1").digest("hex");
}
function passwordHash(credential: string, salt: string, pepper: string) {
  return createHmac("sha256", pepper)
    .update("moments:password:" + salt + ":" + credential)
    .digest("hex");
}
function sessionHash(token: string, key: string) {
  return createHmac("sha256", key)
    .update("moments:session:" + token)
    .digest("hex");
}

async function credentials(c: RequestContext) {
  return c.env.DB.prepare(
    "SELECT salt, password_hash FROM administrator WHERE id=1",
  ).first<Credentials>();
}

function invalidSession(): never {
  throw new ApiError(401, "AUTHENTICATION_REQUIRED", "请重新登录。");
}

// The browser owns cookie lifetime. Renew active sessions without writing on every request.
const day = 86_400_000;
const sessionWindow = 7 * day;

export const verifySession: TokenVerifier = async (token, env) => {
  const key = configuredKey(env);
  if (!key || !/^[a-f0-9]{64}$/u.test(token)) invalidSession();
  const now = Date.now();
  const digest = sessionHash(token, key);
  const row = await env.DB.prepare(
    "SELECT expires_at FROM sessions WHERE token_hash=? AND expires_at>?",
  )
    .bind(digest, now)
    .first<{ expires_at: number }>();
  if (!row) invalidSession();
  if (row.expires_at - now <= day) {
    await env.DB.prepare(
      "UPDATE sessions SET expires_at=? WHERE token_hash=? AND expires_at=?",
    )
      .bind(now + sessionWindow, digest, row.expires_at)
      .run();
  }
  return { userId: "admin" };
};

export async function sessionStatus(c: RequestContext) {
  const key = configuredKey(c.env);
  const kdfSalt = key ? publicSalt(key) : null;
  const needsSetup = !(await c.env.DB.prepare(
    "SELECT 1 FROM administrator WHERE id=1",
  ).first());
  const token = getCookie(c, cookieName);
  if (token && !needsSetup) {
    try {
      await verifySession(token, c.env);
      return { authenticated: true, isAdmin: true, needsSetup, kdfSalt };
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) throw error;
    }
  }
  return { authenticated: false, isAdmin: false, needsSetup, kdfSalt };
}

function writeCookie(c: RequestContext, token: string, maxAge?: number) {
  setCookie(c, cookieName, token, {
    httpOnly: true,
    secure: true,
    sameSite: "Lax",
    path: "/",
    ...(maxAge === undefined ? {} : { maxAge }),
  });
}

async function throttle(c: RequestContext) {
  const key = c.req.header("CF-Connecting-IP") ?? "unknown";
  const limited = () =>
    new ApiError(429, "TOO_MANY_ATTEMPTS", "尝试次数过多，请稍后再试。");
  if (!(await c.env.AUTH_LIMIT.limit({ key })).success) throw limited();
  const now = Date.now();
  const result = await c.env.DB.prepare(
    `
    INSERT INTO auth_attempts VALUES(1, ?, 1)
    ON CONFLICT(id) DO UPDATE SET
      attempts=CASE WHEN started_at<=?1-60000 THEN 1 ELSE attempts+1 END,
      started_at=CASE WHEN started_at<=?1-60000 THEN ?1 ELSE started_at END
    WHERE attempts<20 OR started_at<=?1-60000
    RETURNING attempts`,
  )
    .bind(now)
    .first();
  if (!result) throw limited();
}

async function checkPassword(c: RequestContext, credential: string) {
  const record = await credentials(c);
  if (
    !record ||
    !same(
      record.password_hash,
      passwordHash(credential, record.salt, secret(c)),
    )
  ) {
    throw new ApiError(401, "WRONG_PASSWORD", "管理员密码不正确。");
  }
  return record.password_hash;
}

export async function signIn(
  c: RequestContext,
  input: { credential: string; setupProof?: string },
) {
  const pepper = secret(c);
  await throttle(c);
  const db = c.env.DB;
  let verifier: string;
  const statements: D1PreparedStatement[] = [];
  if (input.setupProof !== undefined) {
    if (await credentials(c))
      throw new ApiError(409, "AUTH_CHANGED", "管理员密码已设置，请登录。");
    if (!same(input.setupProof, hash("moments:setup:v1:" + pepper)))
      throw new ApiError(403, "INVALID_SETUP_KEY", "初始化密钥不正确。");
    const salt = randomBytes(16).toString("hex");
    verifier = passwordHash(input.credential, salt, pepper);
    statements.push(
      db
        .prepare("INSERT OR IGNORE INTO administrator VALUES(1,?,?)")
        .bind(salt, verifier),
    );
  } else {
    verifier = await checkPassword(c, input.credential);
  }
  const token = randomBytes(32).toString("hex");
  const now = Date.now();
  // Bind issuance to the exact credential checked above, including concurrent setup/password changes.
  const results = await db.batch([
    ...statements,
    db.prepare("DELETE FROM sessions WHERE expires_at<=?").bind(now),
    db
      .prepare(
        "INSERT INTO sessions(token_hash,created_at,expires_at) SELECT ?,?,? FROM administrator WHERE id=1 AND password_hash=?",
      )
      .bind(sessionHash(token, pepper), now, now + sessionWindow, verifier),
  ]);
  if (!results.at(-1)?.meta.changes)
    throw new ApiError(
      409,
      "AUTH_CHANGED",
      "管理员密码已设置或更新，请重新登录。",
    );
  writeCookie(c, token);
  return {
    authenticated: true,
    isAdmin: true,
    needsSetup: false,
    kdfSalt: publicSalt(pepper),
  };
}

export async function signOut(c: RequestContext, all: boolean) {
  const token = getCookie(c, cookieName);
  if (all) await c.env.DB.prepare("DELETE FROM sessions").run();
  else if (token)
    await c.env.DB.prepare("DELETE FROM sessions WHERE token_hash=?")
      .bind(sessionHash(token, secret(c)))
      .run();
  writeCookie(c, "", 0);
}

export async function changePassword(
  c: RequestContext,
  input: { currentCredential: string; credential: string },
) {
  await throttle(c);
  const previous = await checkPassword(c, input.currentCredential);
  if (same(input.credential, input.currentCredential))
    throw new ApiError(422, "WEAK_PASSWORD", "请使用不同的新密码。");
  const salt = randomBytes(16).toString("hex");
  const verifier = passwordHash(input.credential, salt, secret(c));
  const db = c.env.DB;
  const [updated] = await db.batch([
    db
      .prepare(
        "UPDATE administrator SET salt=?,password_hash=? WHERE password_hash=?",
      )
      .bind(salt, verifier, previous),
    db
      .prepare(
        "DELETE FROM sessions WHERE EXISTS(SELECT 1 FROM administrator WHERE password_hash=?)",
      )
      .bind(verifier),
  ]);
  if (!updated?.meta.changes) invalidSession();
  writeCookie(c, "", 0);
}

export async function assertAdministrator(
  c: RequestContext,
  verifier: TokenVerifier,
): Promise<void> {
  const token = getCookie(c, cookieName);
  if (!token) invalidSession();
  const { userId } = await verifier(token, c.env);
  if (userId !== "admin")
    throw new ApiError(403, "ADMIN_REQUIRED", "只有管理员可以执行此操作。");
}

export function requireAdministrator(
  verifier: TokenVerifier,
): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    await assertAdministrator(c, verifier);
    await next();
  };
}

export function requireAdministratorForMethods(
  verifier: TokenVerifier,
  methods: readonly string[],
): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    if (methods.includes(c.req.method)) await assertAdministrator(c, verifier);
    await next();
  };
}
