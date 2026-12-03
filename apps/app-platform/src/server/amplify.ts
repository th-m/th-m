import { createHmac, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import { createFixtureGraphHandler } from "./graph-api.ts";

const cookieName = "__Host-app-platform-session";
const sessionDuration = 8 * 60 * 60;
const key = process.env.APP_PLATFORM_EDITOR_KEY;
const origin = process.env.APP_PLATFORM_EDITOR_ORIGIN;
if (!key || key.length < 32 || !origin || !origin.startsWith("https://") || new URL(origin).origin !== origin) {
  throw new Error("App Platform requires an HTTPS origin and a strong editor key.");
}

const graph = createFixtureGraphHandler({ ...process.env, APP_PLATFORM_DB_AMPLIFY: "true" }, origin);
const editor = readFileSync(new URL("../../index.html", import.meta.url));
const login = `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sign in · App Platform</title>
<style>
html{color-scheme:dark;background:#121923;color:#e3ebf6;font:16px system-ui,sans-serif}
body{display:grid;min-height:100dvh;place-items:center;margin:0;padding:1rem;box-sizing:border-box}
main{background:#162334;border:1px solid #3b5170;border-radius:1rem;padding:2rem;width:min(21rem,100%);box-sizing:border-box}
h1{font-size:1.5rem;margin:0 0 1.5rem}form{display:grid;gap:.75rem}
input,button{font:inherit;border:1px solid #425a78;border-radius:.4rem;padding:.65rem}
button{background:#b2d3f5;color:#142639;font-weight:650;cursor:pointer}p{color:#ffb4b4}
</style>
<main><h1>App Platform</h1><form method="post" action="/sign-in">
<label for="key">Editor access key</label><input id="key" name="key" type="password" autocomplete="current-password" required maxlength="128">
<button type="submit">Sign in</button></form></main></html>`;

function signature(value: string) {
  return createHmac("sha256", key!).update(value).digest("base64url");
}

function equal(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

function signedIn(request: IncomingMessage) {
  const cookie = request.headers.cookie?.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${cookieName}=`));
  const match = cookie?.slice(cookieName.length + 1).match(/^(\d{10})\.([A-Za-z0-9_-]{43})$/);
  if (!match) return false;
  const [, expires, token] = match;
  return Number(expires) > Date.now() / 1000 && equal(signature(expires), token);
}

function showLogin(response: ServerResponse, invalid = false) {
  response.writeHead(invalid ? 401 : 200, {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  });
  response.end(invalid ? login.replace("</form>", "</form><p role=alert>Incorrect access key.</p>") : login);
}

async function signIn(request: IncomingMessage, response: ServerResponse) {
  const contentType = request.headers["content-type"]?.split(";")[0]?.trim().toLowerCase();
  if (request.headers.origin !== origin || contentType !== "application/x-www-form-urlencoded") {
    response.writeHead(403).end();
    return;
  }
  const body: Buffer[] = [];
  let length = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > 512) {
      response.writeHead(413).end();
      request.resume();
      return;
    }
    body.push(chunk);
  }
  const supplied = new URLSearchParams(Buffer.concat(body).toString("utf8")).get("key") ?? "";
  if (!equal(signature(supplied), signature(key!))) {
    showLogin(response, true);
    return;
  }
  const expires = Math.floor(Date.now() / 1000) + sessionDuration;
  response.writeHead(303, {
    Location: "/",
    "Set-Cookie": `${cookieName}=${expires}.${signature(String(expires))}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${sessionDuration}`,
  }).end();
}

const server = createServer((request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("X-Content-Type-Options", "nosniff");
  const path = request.url?.split("?")[0];
  if (path === "/sign-in" && request.method === "POST") {
    void signIn(request, response).catch(() => {
      if (!response.headersSent) response.writeHead(400).end();
    });
    return;
  }
  if (path === "/" && (request.method === "GET" || request.method === "HEAD")) {
    if (!signedIn(request)) { showLogin(response); return; }
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    response.end(request.method === "HEAD" ? undefined : editor);
    return;
  }
  if (path?.startsWith("/api/")) {
    if (!signedIn(request)) {
      response.writeHead(401, { "Content-Type": "application/json" }).end('{"error":"Sign in to open App Platform."}');
      return;
    }
    void graph.middleware(request, response, () => { response.writeHead(404).end(); });
    return;
  }
  response.writeHead(404).end();
});

graph.start();
server.once("close", () => void graph.close());
server.listen(Number(process.env.PORT ?? 3000), "0.0.0.0");
