import test from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

// image_gen.js runs its CLI on load, so it is tested as a child process instead of being imported.
const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), "image_gen.js");
const OUTPUT_BYTES = Buffer.from("fake image output");

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "image-gen-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function writeFiles(dir, names) {
  return names.map((name) => {
    const filePath = path.join(dir, name);
    fs.writeFileSync(filePath, `content of ${name}`);
    return filePath;
  });
}

async function startFakeAzure(t) {
  const requests = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      requests.push({ method: req.method, url: req.url, headers: req.headers, body: Buffer.concat(chunks) });
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ data: [{ b64_json: OUTPUT_BYTES.toString("base64") }] }));
    });
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  t.after(() => new Promise((resolve) => {
    server.close(resolve);
    server.closeAllConnections();
  }));
  return { endpoint: `http://127.0.0.1:${server.address().port}`, requests };
}

function runCli(args, endpoint = "http://127.0.0.1:9") {
  const env = {
    ...process.env,
    IMAGEGEN_AZURE_OPENAI_ENDPOINT: endpoint,
    IMAGEGEN_AZURE_OPENAI_API_KEY: "fake-key",
  };
  delete env.IMAGEGEN_AZURE_OPENAI_IMAGE_DEPLOYMENT;
  delete env.IMAGEGEN_AZURE_OPENAI_API_VERSION;
  delete env.OPENAI_API_VERSION;
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [CLI, ...args], {
      env,
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 30_000,
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (chunk) => { stdout += chunk; });
    child.stderr.setEncoding("utf8").on("data", (chunk) => { stderr += chunk; });
    child.once("error", reject);
    child.once("close", (code) => resolve({ code, stdout, stderr }));
  });
}

function runEdit(endpoint, args) {
  return runCli(["edit", "--prompt", "test", ...args], endpoint);
}

async function dryRunGenerate(args) {
  const result = await runCli(["generate", "--prompt", "test", ...args, "--dry-run"]);
  assert.equal(result.code, 0, result.stderr);
  return JSON.parse(result.stdout);
}

async function uploadedFiles(request) {
  const form = await new Response(request.body, { headers: request.headers }).formData();
  const files = [];
  for (const [field, value] of form) {
    if (typeof value === "string") continue;
    files.push({ field, type: value.type, name: value.name, content: await value.text() });
  }
  return files;
}

async function editAndReadUpload(t, { images, mask }) {
  const dir = tempDir(t);
  const { endpoint, requests } = await startFakeAzure(t);
  const out = path.join(dir, "out", "result.png");
  const args = writeFiles(dir, images).flatMap((filePath) => ["--image", filePath]);
  if (mask) args.push("--mask", ...writeFiles(dir, [mask]));

  const result = await runEdit(endpoint, [...args, "--out", out]);

  assert.equal(result.code, 0, result.stderr);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].method, "POST");
  assert.match(requests[0].url, /\/deployments\/gpt-image-2\.6-flare\/images\/edits\?/);
  assert.deepEqual(fs.readFileSync(out), OUTPUT_BYTES);
  return uploadedFiles(requests[0]);
}

function expectedFile(field, type, name) {
  return { field, type, name, content: `content of ${name}` };
}

test("edit sends a single image as image with its MIME type", async (t) => {
  const files = await editAndReadUpload(t, { images: ["one.png"] });
  assert.deepEqual(files, [expectedFile("image", "image/png", "one.png")]);
});

test("edit sends multiple images as image[] with MIME types from their extensions", async (t) => {
  const files = await editAndReadUpload(t, { images: ["a.png", "b.JPG", "c.jpeg", "d.webp"] });
  assert.deepEqual(files, [
    expectedFile("image[]", "image/png", "a.png"),
    expectedFile("image[]", "image/jpeg", "b.JPG"),
    expectedFile("image[]", "image/jpeg", "c.jpeg"),
    expectedFile("image[]", "image/webp", "d.webp"),
  ]);
});

test("edit sends the mask as mask with type image/png", async (t) => {
  const files = await editAndReadUpload(t, { images: ["one.png"], mask: "mask.png" });
  assert.deepEqual(files, [
    expectedFile("image", "image/png", "one.png"),
    expectedFile("mask", "image/png", "mask.png"),
  ]);
});

test("edit rejects an unsupported image extension before sending a request", async (t) => {
  const dir = tempDir(t);
  const { endpoint, requests } = await startFakeAzure(t);
  const [gif] = writeFiles(dir, ["animation.gif"]);

  const result = await runEdit(endpoint, ["--image", gif, "--out", path.join(dir, "result.png")]);

  assert.equal(requests.length, 0, "no request should be sent");
  assert.notEqual(result.code, 0);
  assert.match(result.stderr, /Unsupported image format/);
});

test("generate defaults to gpt-image-2.6-flare", async () => {
  const request = await dryRunGenerate([]);
  assert.equal(request.model, "gpt-image-2.6-flare");
});

for (const model of [
  "gpt-image-2.6-flare",
  "gpt-image-2.6-sunburst",
  "gpt-image-2.5-flare",
  "gpt-image-2.5-sunburst",
]) {
  test(`${model} accepts flexible sizes, extended quality, and transparency`, async () => {
    for (const quality of ["xhigh", "max"]) {
      const request = await dryRunGenerate([
        "--model", model, "--size", "2048x1152", "--quality", quality, "--background", "transparent",
      ]);
      assert.equal(request.model, model);
      assert.equal(request.size, "2048x1152");
      assert.equal(request.quality, quality);
      assert.equal(request.background, "transparent");
    }
  });
}

test("gpt-image-2 still rejects extended quality and transparency", async () => {
  const quality = await runCli(["generate", "--prompt", "test", "--model", "gpt-image-2", "--quality", "xhigh", "--dry-run"]);
  assert.notEqual(quality.code, 0);
  assert.match(quality.stderr, /quality must be one of low, medium, high, auto for gpt-image-2/);

  const transparent = await runCli(["generate", "--prompt", "test", "--model", "gpt-image-2", "--background", "transparent", "--dry-run"]);
  assert.notEqual(transparent.code, 0);
  assert.match(transparent.stderr, /Use --model gpt-image-2\.6-flare/);
});

test("generate sends complexity only when it is set", async (t) => {
  const dir = tempDir(t);
  const { endpoint, requests } = await startFakeAzure(t);
  for (const [name, extra] of [["set.png", ["--complexity", "low"]], ["unset.png", []]]) {
    const result = await runCli(["generate", "--prompt", "test", "--out", path.join(dir, name), ...extra], endpoint);
    assert.equal(result.code, 0, result.stderr);
  }
  const bodies = requests.map((request) => JSON.parse(request.body));
  assert.equal(bodies[0].complexity, "low");
  assert.equal("complexity" in bodies[1], false);
});

test("edit sends complexity as a form field", async (t) => {
  const dir = tempDir(t);
  const { endpoint, requests } = await startFakeAzure(t);
  const [image] = writeFiles(dir, ["one.png"]);
  const result = await runEdit(endpoint, ["--image", image, "--complexity", "medium", "--out", path.join(dir, "out.png")]);
  assert.equal(result.code, 0, result.stderr);
  const form = await new Response(requests[0].body, { headers: requests[0].headers }).formData();
  assert.equal(form.get("complexity"), "medium");
});

test("generate-batch lets a job override complexity", async (t) => {
  const dir = tempDir(t);
  const { endpoint, requests } = await startFakeAzure(t);
  const input = path.join(dir, "jobs.jsonl");
  fs.writeFileSync(input, '{"prompt":"first","complexity":"high"}\n{"prompt":"second"}\n');
  const result = await runCli([
    "generate-batch", "--input", input, "--out-dir", path.join(dir, "out"), "--concurrency", "1", "--no-augment", "--complexity", "low",
  ], endpoint);
  assert.equal(result.code, 0, result.stderr);
  const sent = requests.map((request) => JSON.parse(request.body)).map(({ prompt, complexity }) => [prompt, complexity]);
  assert.deepEqual(sent, [["first", "high"], ["second", "low"]]);
});

test("complexity rejects invalid values and models that do not support it", async () => {
  const invalid = await runCli(["generate", "--prompt", "test", "--complexity", "auto", "--dry-run"]);
  assert.notEqual(invalid.code, 0);
  assert.match(invalid.stderr, /complexity must be one of low, medium, high/);

  for (const command of [["generate"], ["edit", "--image", CLI.replace(/image_gen\.js$/, "../assets/imagegen.png")]]) {
    const unsupported = await runCli([...command, "--prompt", "test", "--model", "gpt-image-2.5-flare", "--complexity", "low", "--dry-run"]);
    assert.notEqual(unsupported.code, 0);
    assert.match(unsupported.stderr, /complexity is supported only by gpt-image-2\.6-flare, gpt-image-2\.6-sunburst/);
  }
});

const noPython = spawnSync("python3", ["--version"]).status === 0 ? false : "python3 is not available";

test("image_gen.py prefers IMAGEGEN_ variables and falls back to the unprefixed names", { skip: noPython }, () => {
  const unprefixed = {
    AZURE_OPENAI_ENDPOINT: "http://127.0.0.1:9",
    AZURE_OPENAI_API_KEY: "fake-key",
    AZURE_OPENAI_IMAGE_DEPLOYMENT: "gpt-image-unprefixed",
    AZURE_OPENAI_API_VERSION: "unprefixed-version",
  };
  const prefixed = {
    IMAGEGEN_AZURE_OPENAI_ENDPOINT: "http://127.0.0.1:9",
    IMAGEGEN_AZURE_OPENAI_API_KEY: "fake-key",
    IMAGEGEN_AZURE_OPENAI_IMAGE_DEPLOYMENT: "gpt-image-prefixed",
    IMAGEGEN_AZURE_OPENAI_API_VERSION: "prefixed-version",
  };
  const base = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.includes("OPENAI")));
  const run = (vars) => {
    const result = spawnSync("python3", [CLI.replace(/\.js$/, ".py"), "generate", "--prompt", "test", "--dry-run"], {
      env: { ...base, ...vars },
      encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stderr);
    const { model, api_version } = JSON.parse(result.stdout);
    return { model, api_version, credentialsFound: result.stderr.includes("Azure OpenAI environment is set") };
  };

  const fromPrefixed = { model: "gpt-image-prefixed", api_version: "prefixed-version", credentialsFound: true };
  assert.deepEqual(run(prefixed), fromPrefixed);
  assert.deepEqual(run({ ...unprefixed, ...prefixed }), fromPrefixed);
  assert.deepEqual(run(unprefixed), { model: "gpt-image-unprefixed", api_version: "unprefixed-version", credentialsFound: true });
  assert.match(
    spawnSync("python3", [CLI.replace(/\.js$/, ".py"), "generate", "--prompt", "test"], { env: base, encoding: "utf8" }).stderr,
    /IMAGEGEN_AZURE_OPENAI_ENDPOINT, IMAGEGEN_AZURE_OPENAI_API_KEY not set/,
  );
});
