import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker.js";

test("GET /health returns 200 ok", async () => {
  const res = await worker.fetch(new Request("https://example.workers.dev/health"));
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.service, "civic-grid-watch");
});

test("GET / returns HTML with SEO, OpenGraph, and JSON-LD", async () => {
  const res = await worker.fetch(new Request("https://example.workers.dev/"));
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /<meta name="description"/);
  assert.match(html, /<meta property="og:title"/);
  assert.match(html, /<meta name="twitter:card"/);
  assert.match(html, /application\/ld\+json/);
});

test("GET /llms.txt, /robots.txt, /sitemap.xml return 200", async () => {
  for (const path of ["/llms.txt", "/robots.txt", "/sitemap.xml"]) {
    const res = await worker.fetch(new Request(`https://example.workers.dev${path}`));
    assert.equal(res.status, 200, `Expected 200 for ${path}`);
  }
});

test("OPTIONS preflight returns 204 with CORS headers", async () => {
  const res = await worker.fetch(new Request("https://example.workers.dev/api/telemetry", { method: "OPTIONS" }));
  assert.equal(res.status, 204);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), "*");
});

test("GET /unknown returns 404 JSON", async () => {
  const res = await worker.fetch(new Request("https://example.workers.dev/unknown"));
  assert.equal(res.status, 404);
  const body = await res.json();
  assert.equal(body.ok, false);
});
