import { createHash } from "node:crypto";
import { env } from "cloudflare:workers";
import { beforeEach, expect, it } from "vitest";
import { createApp } from "../src/app";

const app = createApp();
const setupKey = "0123456789abcdef".repeat(4);
const credential = "a".repeat(64);
const setupProof = createHash("sha256")
  .update("moments:setup:v1:" + setupKey)
  .digest("hex");
const origin = env.ALLOWED_ORIGIN;
const bindings = {
  ...env,
  DB: env.DB,
  AUTH_LIMIT: env.AUTH_LIMIT,
  ALLOWED_ORIGIN: origin,
  AUTH_SECRET: setupKey,
};
let ip: string;
beforeEach(async () => {
  ip = crypto.randomUUID();
  await env.DB.batch(
    ["sessions", "administrator", "auth_attempts"].map((table) =>
      env.DB.prepare("DELETE FROM " + table),
    ),
  );
});
function post(
  path: string,
  body?: unknown,
  cookie = "",
  source = origin,
  config = bindings,
) {
  return app.request(
    "/api/v1/auth/" + path,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "CF-Connecting-IP": ip,
        Cookie: cookie,
        ...(source ? { Origin: source } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    },
    config,
  );
}
function get(path: string, cookie = "") {
  return app.request(
    "/api/v1/" + path,
    { headers: { Cookie: cookie } },
    bindings,
  );
}
async function setup() {
  const response = await post("setup", {
    credential,
    setupProof,
  });
  expect(response.status).toBe(200);
  return response.headers.get("set-cookie") ?? "";
}
it("requires a configured secret, valid origin, strong credential and deployment proof", async () => {
  expect(await (await get("auth/me")).json()).toMatchObject({
    authenticated: false,
    isAdmin: false,
    needsSetup: true,
  });
  const body = { credential, setupProof };
  expect((await post("setup", body, "", "")).status).toBe(403);
  expect((await post("setup", body, "", "https://other.example")).status).toBe(
    403,
  );
  expect(
    (await post("setup", body, "", origin, { ...bindings, AUTH_SECRET: "" }))
      .status,
  ).toBe(503);
  expect((await post("setup", { ...body, credential: "short" })).status).toBe(
    422,
  );
  expect(
    (await post("setup", { ...body, setupProof: "b".repeat(64) })).status,
  ).toBe(403);
  expect((await get("settings")).status).toBe(401);
});
it("initializes once, stores only hashes and revokes the current session", async () => {
  const header = await setup();
  expect(header).toMatch(/HttpOnly/u);
  expect(header).toMatch(/Secure/u);
  expect(header).not.toMatch(/Max-Age|Expires/iu);
  expect(header).toMatch(/SameSite=Lax/u);
  const cookie = header.split(";")[0] ?? "";
  const record = await env.DB.prepare(
    "SELECT * FROM administrator JOIN sessions",
  ).first();
  for (const value of [
    credential,
    setupKey,
    cookie.slice(cookie.indexOf("=") + 1),
  ])
    expect(JSON.stringify(record)).not.toContain(value);
  expect((await post("setup", { credential, setupProof })).status).toBe(409);
  expect(await (await get("auth/me", cookie)).json()).toMatchObject({
    authenticated: true,
    isAdmin: true,
    needsSetup: false,
  });
  expect((await get("settings", cookie)).status).toBe(200);
  expect((await post("logout", undefined, cookie, "")).status).toBe(403);
  const logout = await post("logout", undefined, cookie);
  expect(logout.status).toBe(204);
  expect(logout.headers.get("set-cookie")).toContain("Max-Age=0");
  expect((await get("settings", cookie)).status).toBe(401);
});
it("invalidates every session on credential change and global logout, and rejects expired cookies", async () => {
  const cookie = (await setup()).split(";")[0] ?? "";
  const second = await post("login", { credential });
  expect(second.status).toBe(200);
  expect(second.headers.get("set-cookie")).not.toContain("Max-Age");
  const other = second.headers.get("set-cookie")?.split(";")[0] ?? "";
  const replacement = "b".repeat(64);
  expect(
    (
      await post(
        "password",
        { currentCredential: replacement, credential },
        cookie,
      )
    ).status,
  ).toBe(401);
  expect(
    (
      await post(
        "password",
        { currentCredential: credential, credential: replacement },
        cookie,
      )
    ).status,
  ).toBe(204);
  expect((await get("settings", cookie)).status).toBe(401);
  expect((await get("settings", other)).status).toBe(401);
  expect((await post("login", { credential })).status).toBe(401);
  const login = async () =>
    (await post("login", { credential: replacement })).headers
      .get("set-cookie")
      ?.split(";")[0] ?? "";
  const active = await login();
  const another = await login();
  expect((await post("logout-all", undefined, active)).status).toBe(204);
  expect((await get("settings", another)).status).toBe(401);
  const expired = await login();
  await env.DB.prepare("UPDATE sessions SET expires_at=0").run();
  expect((await get("settings", expired)).status).toBe(401);
});
it("rejects concurrent setup and limits repeated attempts", async () => {
  const results = await Promise.all([
    post("setup", { credential, setupProof }),
    post("setup", { credential: "c".repeat(64), setupProof }),
  ]);
  expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  for (let i = 0; i < 20; i++) await post("setup", { credential, setupProof });
  expect((await post("login", { credential })).status).toBe(429);
});

it("isolates auth data from backups and refuses foreign writes and stale keys", async () => {
  const cookie = (await setup()).split(";")[0] ?? "";
  const backup = await get("maintenance/backup", cookie);
  expect(backup.status).toBe(200);
  const data = await backup.text();
  expect(data).not.toMatch(
    /password_hash|token_hash|setupProof|credential|kdfSalt/u,
  );
  expect(data).not.toContain(setupKey);
  for (const source of ["", "https://other.example"]) {
    const response = await app.request(
      "/api/v1/posts",
      {
        method: "POST",
        headers: {
          Cookie: cookie,
          "Content-Type": "application/json",
          ...(source ? { Origin: source } : {}),
        },
        body: JSON.stringify({
          kind: "article",
          content: "跨站写入",
          images: [],
        }),
      },
      bindings,
    );
    expect(response.status).toBe(403);
  }
  for (const key of ["", "new-secret".repeat(5)]) {
    const response = await app.request(
      "/api/v1/settings",
      { headers: { Cookie: cookie } },
      { ...bindings, AUTH_SECRET: key },
    );
    expect(response.status).toBe(401);
  }
  const invalid = await get("settings", "__Host-moments=" + "0".repeat(64));
  expect(invalid.status).toBe(401);
});

it("does not accept a setup proof through the login endpoint or allow a second account", async () => {
  const response = await post("login", { setupProof, credential });
  expect(response.status).toBe(422);
  expect((await post("login", { credential })).status).toBe(401);
  expect((await get("auth/me")).headers.get("cache-control")).toBe("no-store");
  await setup();
  expect(
    (await post("setup", { setupProof, credential: "d".repeat(64) })).status,
  ).toBe(409);
  expect((await post("login", { credential: "d".repeat(64) })).status).toBe(
    401,
  );
});

it("renews a browser session near expiry without reviving revoked sessions", async () => {
  const cookie = (await setup()).split(";")[0] ?? "";
  const soon = Date.now() + 60_000;
  await env.DB.prepare("UPDATE sessions SET expires_at=?").bind(soon).run();
  expect((await get("settings", cookie)).status).toBe(200);
  const expiry = await env.DB.prepare("SELECT expires_at FROM sessions")
    .first<number>("expires_at");
  expect(expiry).toBeGreaterThan(soon);
  expect((await post("logout", undefined, cookie)).status).toBe(204);
  expect((await get("settings", cookie)).status).toBe(401);
});
