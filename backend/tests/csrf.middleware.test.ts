import assert from "node:assert/strict";
import type { Server } from "node:http";
import express from "express";
import { test } from "node:test";
import { errorMiddleware } from "../src/middleware/error.middleware";
import type { RequestHandler } from "express";

const frontendOrigin = "http://localhost:5173";
process.env.FRONTEND_URL = frontendOrigin;

const csrfMiddleware = require("../src/middleware/csrf.middleware") as {
  csrfProtection: RequestHandler;
  documentUploadCsrfProtection: RequestHandler;
};

interface RequestOptions {
  method?: string;
  origin?: string | null;
  contentType?: string | null;
  body?: string;
}

async function withCsrfServer(
  run: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const app = express();
  const accepted: RequestHandler = (_request, response) => {
    response.status(204).end();
  };

  app.all("/json", csrfMiddleware.csrfProtection, accepted);
  app.all(
    "/documents",
    csrfMiddleware.documentUploadCsrfProtection,
    accepted,
  );
  app.use(errorMiddleware);

  const server = await new Promise<Server>((resolve, reject) => {
    const listeningServer = app.listen(0);
    listeningServer.once("error", reject);
    listeningServer.once("listening", () => resolve(listeningServer));
  });

  const address = server.address();
  assert.ok(address && typeof address !== "string");

  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

function send(
  baseUrl: string,
  route: "/json" | "/documents",
  options: RequestOptions = {},
): Promise<Response> {
  const headers = new Headers();
  if (options.origin !== null) {
    headers.set("Origin", options.origin ?? frontendOrigin);
  }
  if (options.contentType !== null) {
    headers.set(
      "Content-Type",
      options.contentType ?? "multipart/form-data; boundary=HomeDocBoundary",
    );
  }

  const request: RequestInit = {
    method: options.method ?? "POST",
    headers,
  };
  if (options.body !== undefined) {
    request.body = options.body;
  }

  return fetch(`${baseUrl}${route}`, request);
}

async function assertError(
  response: Response,
  status: number,
  code: string,
): Promise<void> {
  assert.equal(response.status, status);
  const body = (await response.json()) as {
    error: { code: string; details: unknown[] };
  };
  assert.equal(body.error.code, code);
  assert.deepEqual(body.error.details, []);
}

test("accepts multipart only with a valid boundary and configured Origin", async () => {
  await withCsrfServer(async (baseUrl) => {
    const response = await send(baseUrl, "/documents", {
      contentType: 'multipart/form-data; boundary="----HomeDocBoundary_42"',
      body: "intentionally not parsed by CSRF middleware",
    });

    assert.equal(response.status, 204);
  });
});

test("rejects multipart without a valid boundary", async () => {
  await withCsrfServer(async (baseUrl) => {
    const missingContentType = await send(baseUrl, "/documents", {
      contentType: null,
    });
    await assertError(missingContentType, 415, "UNSUPPORTED_MEDIA_TYPE");

    const missingBoundary = await send(baseUrl, "/documents", {
      contentType: "multipart/form-data",
    });
    await assertError(missingBoundary, 415, "UNSUPPORTED_MEDIA_TYPE");

    const emptyBoundary = await send(baseUrl, "/documents", {
      contentType: "multipart/form-data; boundary=",
    });
    await assertError(emptyBoundary, 415, "UNSUPPORTED_MEDIA_TYPE");
  });
});

test("rejects missing and untrusted Origins for multipart requests", async () => {
  await withCsrfServer(async (baseUrl) => {
    const missingOrigin = await send(baseUrl, "/documents", {
      origin: null,
    });
    await assertError(missingOrigin, 403, "CSRF_ORIGIN_INVALID");

    const untrustedOrigin = await send(baseUrl, "/documents", {
      origin: "https://attacker.example",
    });
    await assertError(untrustedOrigin, 403, "CSRF_ORIGIN_INVALID");
  });
});

test("rejects JSON and text content types on multipart protection", async () => {
  await withCsrfServer(async (baseUrl) => {
    const jsonResponse = await send(baseUrl, "/documents", {
      contentType: "application/json",
    });
    await assertError(jsonResponse, 415, "UNSUPPORTED_MEDIA_TYPE");

    const textResponse = await send(baseUrl, "/documents", {
      contentType: "text/plain",
    });
    await assertError(textResponse, 415, "UNSUPPORTED_MEDIA_TYPE");
  });
});

test("keeps JSON protection unchanged and safe methods exempt", async () => {
  await withCsrfServer(async (baseUrl) => {
    const jsonResponse = await send(baseUrl, "/json", {
      contentType: "application/json; charset=utf-8",
    });
    assert.equal(jsonResponse.status, 204);

    const multipartOnJsonRoute = await send(baseUrl, "/json");
    await assertError(
      multipartOnJsonRoute,
      415,
      "UNSUPPORTED_MEDIA_TYPE",
    );

    for (const method of ["GET", "HEAD", "OPTIONS"]) {
      const documentResponse = await send(baseUrl, "/documents", {
        method,
        origin: null,
        contentType: null,
      });
      assert.equal(documentResponse.status, 204, method);

      const jsonRouteResponse = await send(baseUrl, "/json", {
        method,
        origin: null,
        contentType: null,
      });
      assert.equal(jsonRouteResponse.status, 204, method);
    }
  });
});
