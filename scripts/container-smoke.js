const assert = require("node:assert/strict");
const app = require("./src/app");

// Run inside the image from /app, without connecting to a real database.
const server = app.listen(0, "127.0.0.1", async () => {
  const base = "http://127.0.0.1:" + server.address().port;

  async function get(path, expectedStatus) {
    const result = await fetch(base + path, { signal: AbortSignal.timeout(5000) });
    assert.equal(result.status, expectedStatus, path);
    return result;
  }

  try {
    await (await get("/health", 200)).json();
    await (await get("/ready", 503)).json();
    await (await get("/api/transactions", 401)).json();
    const spec = await (await get("/openapi.json", 200)).json();
    assert.ok(spec.paths["/ready"]);
    assert.match(await (await get("/api-docs/", 200)).text(), /swagger-ui/);
    console.log("Container smoke checks passed");
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    server.close();
  }
});
