import { readFile } from "node:fs/promises";
import path from "node:path";

const API_ROOT = "https://generativelanguage.googleapis.com/v1beta";
const DEFAULT_GENERATION_MODEL = "gemini-2.5-flash-lite";
const EMBEDDING_MODEL = "gemini-embedding-001";
let apiKeyForRedaction;

function parseEnvFile(text) {
  const values = new Map();
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const separator = trimmed.indexOf("=");
    if (separator < 1) continue;

    const name = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    } else {
      value = value.replace(/\s+#.*$/, "").trim();
    }
    values.set(name, value);
  }
  return values;
}

function normalizeModelName(name) {
  return name.trim().replace(/^models\//, "");
}

function redact(message, key) {
  return message
    .split(key)
    .join("[redacted]")
    .split(encodeURIComponent(key))
    .join("[redacted]");
}

async function main() {
  let fileValues = new Map();
  try {
    fileValues = parseEnvFile(
      await readFile(path.resolve(process.cwd(), ".env.local"), "utf8"),
    );
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }

  const apiKey = process.env.GEMINI_API_KEY || fileValues.get("GEMINI_API_KEY");
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing from the environment and .env.local.");
  }
  apiKeyForRedaction = apiKey;

  const configuredModel =
    process.env.GEMINI_MODEL ||
    fileValues.get("GEMINI_MODEL") ||
    DEFAULT_GENERATION_MODEL;
  const expected = [
    { name: normalizeModelName(configuredModel), method: "generateContent" },
    { name: EMBEDDING_MODEL, method: "embedContent" },
  ];
  const models = [];
  let pageToken;

  do {
    const url = new URL(`${API_ROOT}/models`);
    url.searchParams.set("key", apiKey);
    url.searchParams.set("pageSize", "1000");
    if (pageToken) url.searchParams.set("pageToken", pageToken);

    const response = await fetch(url, { headers: { Accept: "application/json" } });
    const responseBody = await response.text();
    if (!response.ok) {
      let message = responseBody || response.statusText;
      try {
        const payload = JSON.parse(responseBody);
        if (typeof payload.error?.message === "string") {
          message = payload.error.message;
        }
      } catch {
        // Keep the response body as the diagnostic when it is not JSON.
      }
      throw new Error(
        `ListModels failed (${response.status} ${response.statusText}): ${redact(message, apiKey)}`,
      );
    }

    const payload = JSON.parse(responseBody);
    models.push(...(payload.models ?? []));
    pageToken = payload.nextPageToken;
  } while (pageToken);

  let allAvailable = true;
  for (const target of expected) {
    const model = models.find(
      (entry) => normalizeModelName(entry.name ?? "") === target.name,
    );
    const supported = model?.supportedGenerationMethods ?? [];
    const available = Boolean(model && supported.includes(target.method));
    console.log(
      `${target.name}: ${available ? "available" : "not available"}` +
        (model ? ` (${supported.join(", ") || "no supported methods listed"})` : ""),
    );
    allAvailable &&= available;
  }

  if (!allAvailable) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(
    apiKeyForRedaction ? redact(message, apiKeyForRedaction) : message,
  );
  process.exitCode = 1;
});
