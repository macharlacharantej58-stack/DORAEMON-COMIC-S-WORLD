import assert from "node:assert/strict";
import express from "express";
import test from "node:test";
import { createCorsMiddleware } from "../config/cors.js";

test("allows configured frontend origins and blocks unlisted origins", async () => {
  const origins = [
    "https://doraemon-comic-world.vercel.app",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
  ];
  const app = express();
  app.use(createCorsMiddleware(` ${origins[0]}, ${origins[1]}, ${origins[2]},${origins[0]} `));
  app.get("/api/books", (_, response) => response.json({ books: [] }));

  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const address = server.address();
  const apiUrl = `http://127.0.0.1:${address.port}/api/books`;

  try {
    for (const origin of origins) {
      const response = await fetch(apiUrl, { headers: { Origin: origin } });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("access-control-allow-origin"), origin);
      assert.equal(response.headers.get("access-control-allow-credentials"), "true");
    }

    const blockedResponse = await fetch(apiUrl, { headers: { Origin: "https://unlisted.example" } });
    assert.equal(blockedResponse.status, 200);
    assert.equal(blockedResponse.headers.get("access-control-allow-origin"), null);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
});

test("allows preflight requests from this project's Vercel deployment URLs", async () => {
  const origins = [
    "https://doraemon-comic-world-qbwh6l047-macharlacharantej58-3041.vercel.app",
    "https://doraemon-comic-world-abcdef123-macharlacharantej58-3041.vercel.app",
  ];
  const app = express();
  app.use(createCorsMiddleware("https://doraemon-comic-world.vercel.app"));

  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const address = server.address();
  const apiUrl = `http://127.0.0.1:${address.port}/api/auth/register`;

  try {
    for (const origin of origins) {
      const response = await fetch(apiUrl, {
        method: "OPTIONS",
        headers: {
          Origin: origin,
          "Access-Control-Request-Method": "POST",
          "Access-Control-Request-Headers": "content-type",
        },
      });

      assert.equal(response.status, 204);
      assert.equal(response.headers.get("access-control-allow-origin"), origin);
      assert.match(response.headers.get("access-control-allow-methods"), /POST/);
      assert.match(response.headers.get("access-control-allow-headers"), /content-type/i);
    }

    const unlistedResponse = await fetch(apiUrl, {
      method: "OPTIONS",
      headers: {
        Origin: "https://doraemon-comic-world-abcdef123-other-account.vercel.app",
        "Access-Control-Request-Method": "POST",
      },
    });
    assert.equal(unlistedResponse.status, 204);
    assert.equal(unlistedResponse.headers.get("access-control-allow-origin"), null);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
});

test("rejects an empty configured origin list", () => {
  assert.throws(() => createCorsMiddleware(" , , "), /CLIENT_URL must contain at least one origin/);
});
