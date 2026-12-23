import { GoogleGenAI } from "@google/genai";
import process from "node:process";
import {
  ProviderApiError,
  ProviderResponseError,
  ProviderTransportError,
  logProviderFailure,
} from "./providerErrors.js";

const RETRYABLE_STATUSES = new Set([429, 503, 504]);
const MAX_RETRY_AFTER_MS = 30000;

function readRetryAfter(error, capturedHeader) {
  const headers = error?.rawResponse?.headers || error?.response?.headers;
  const value = capturedHeader || headers?.get?.("retry-after");
  if (!value) return null;
  const seconds = Number(value);
  const delayMs = Number.isFinite(seconds)
    ? seconds * 1000
    : Date.parse(value) - Date.now();
  return Number.isFinite(delayMs) && delayMs >= 0 && delayMs <= MAX_RETRY_AFTER_MS
    ? delayMs
    : Number.POSITIVE_INFINITY;
}

function configuredTimeoutMs() {
  const configured = Number.parseInt(process.env.GEMINI_TIMEOUT_MS || "45000", 10);
  return Number.isInteger(configured) ? Math.min(120000, Math.max(5000, configured)) : 45000;
}

function isRequestTimeout(error) {
  return /timeout|timedout/i.test(error?.name || "") || error?.code === "ETIMEDOUT";
}

const pause = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

export async function askGemini({ systemPrompt, input }) {
  if (!process.env.GEMINI_API_KEY) {
    const error = new Error("GEMINI_API_KEY is not configured.");
    error.category = "configuration";
    throw error;
  }
  const model = process.env.GEMINI_MODEL || "gemini-3.8-flash";
  const fallbackModel = process.env.GEMINI_FALLBACK_MODEL || "gemini-3.5-flash-lite";
  const timeout = configuredTimeoutMs();
  const baseFetch = globalThis.fetch;
  async function generateWithModel(selectedModel, maxAttempts) {
    let retryAfterHeader = null;
    const fetchWithRetryHeader = async (...args) => {
      const result = await baseFetch(...args);
      retryAfterHeader = result?.headers?.get?.("retry-after") || null;
      return result;
    };
    const client = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { timeout, retryOptions: { attempts: 1 }, fetch: fetchWithRetryHeader },
    });
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      try {
        return await client.models.generateContent({
          model: selectedModel,
          contents: input,
          config: {
            systemInstruction: systemPrompt,
            maxOutputTokens: 700,
            temperature: 0.3,
            automaticContinuation: false,
          },
        });
      } catch (cause) {
        const responseRetryAfter = retryAfterHeader;
        retryAfterHeader = null;
        const status = Number.isInteger(cause?.status)
          ? cause.status
          : Number.isInteger(cause?.httpStatus) ? cause.httpStatus : null;
        if (RETRYABLE_STATUSES.has(status) && attempt < maxAttempts - 1) {
          const retryAfter = readRetryAfter(cause, responseRetryAfter);
          if (retryAfter === Number.POSITIVE_INFINITY) {
            throw new ProviderApiError("Gemini", status, { status });
          }
          const backoff = Math.min(4000, 500 * (2 ** attempt));
          const jittered = Math.round(backoff * (0.75 + Math.random() * 0.5));
          await pause(retryAfter ?? jittered);
          continue;
        }
        if (status !== null) {
          throw new ProviderApiError("Gemini", status, {
            status,
            retryAfterMs: readRetryAfter(cause, responseRetryAfter),
          });
        }
        if (isRequestTimeout(cause)) {
          throw new ProviderTransportError("Gemini", "timeout");
        }
        throw new ProviderTransportError("Gemini");
      }
    }
  }

  let response;
  try {
    response = await generateWithModel(model, 2);
  } catch (primaryError) {
    const mayFallback = (primaryError instanceof ProviderApiError && RETRYABLE_STATUSES.has(primaryError.httpStatus)) ||
      (primaryError instanceof ProviderTransportError && primaryError.category === "timeout");
    if (!mayFallback || fallbackModel === model) throw primaryError;
    logProviderFailure("Gemini primary model fallback", primaryError);
    response = await generateWithModel(fallbackModel, 1);
  }
  const text = response?.text || "";
  if (!text.trim()) {
    throw new ProviderResponseError("Gemini");
  }

  return text.trim();
}
