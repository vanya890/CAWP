import express from "express";
import path from "path";
import { GoogleGenAI, Type } from "@google/genai";
import { createServer as createViteServer } from "vite";
import { worldGenGeminiSchema, actionResGeminiSchema, enrichCharacterGeminiSchema, enrichFactionGeminiSchema, enrichLocationGeminiSchema, enrichLoreGeminiSchema } from "./src/schemas/aiSchemas";
import { getCharacterActiveStatusEffects, checkCharacterRestrictions } from "./src/core/statusEffects";
import { evaluateActionDiceRoll, rollD20 } from "./src/core/dnd";
import { logGeminiDiagnosticError } from "./src/utils/geminiDiagnostics";
import { strictJsonParse, enforceStrictSchema } from "./src/core/strictSchemaParser";
import { 
  buildWorldGenSystemInstruction, 
  buildWorldGenUserPrompt, 
  buildActionSystemInstruction, 
  buildActionUserPrompt, 
  buildEnrichPrompt, 
  buildNarrativeEditPrompt, 
  getAtmosphereGuidelines, 
  getDifficultyGuidelines 
} from "./src/core/promptBuilders";
import { sanitizeSuggestedActions, ensureLocationNpcNameSeparation } from "./src/core/relational";

const app = express();
app.use(express.json({ limit: "50mb" }));
const PORT = 3000;

// Convert GenAI schema format to standard OpenAPI / JSON Schema format for custom endpoints
function convertGenAiSchemaToJsonSchema(schema: any): any {
  if (!schema || typeof schema !== "object") return schema;
  const out: any = {};
  for (const [k, v] of Object.entries(schema)) {
    if (k === "type" && typeof v === "string") {
      out.type = v.toLowerCase();
    } else if (k === "properties" && typeof v === "object" && v !== null) {
      out.properties = {};
      for (const [pk, pv] of Object.entries(v as any)) {
        out.properties[pk] = convertGenAiSchemaToJsonSchema(pv);
      }
    } else if (k === "items" && typeof v === "object" && v !== null) {
      out.items = convertGenAiSchemaToJsonSchema(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

const worldGenJsonSchema = convertGenAiSchemaToJsonSchema(worldGenGeminiSchema);
const actionResJsonSchema = convertGenAiSchemaToJsonSchema(actionResGeminiSchema);
const enrichCharacterJsonSchema = convertGenAiSchemaToJsonSchema(enrichCharacterGeminiSchema);
const enrichFactionJsonSchema = convertGenAiSchemaToJsonSchema(enrichFactionGeminiSchema);
const enrichLocationJsonSchema = convertGenAiSchemaToJsonSchema(enrichLocationGeminiSchema);
const enrichLoreJsonSchema = convertGenAiSchemaToJsonSchema(enrichLoreGeminiSchema);

// Normalize custom endpoint URLs (handles http/v1, /v1, missing protocols, IP:ports, trailing slashes)
export function normalizeCustomEndpointUrl(rawUrl: string): string {
  let url = (rawUrl || "").trim();
  if (!url) return "";

  // Fix typos like http/v1 or https/v1
  if (/^https?\/(?!\/)/i.test(url)) {
    url = url.replace(/^(https?)\//i, "$1://");
  }

  // Ensure protocol is present
  if (!/^https?:\/\//i.test(url)) {
    url = `http://${url}`;
  }

  // Strip trailing slashes
  url = url.replace(/\/+$/, "");

  // If already ends in /chat/completions or /completions, return as is
  if (url.endsWith("/chat/completions") || url.endsWith("/completions")) {
    return url;
  }

  // If ends in /v1 or /api/v1, append /chat/completions
  if (url.endsWith("/v1") || url.endsWith("/api/v1")) {
    return `${url}/chat/completions`;
  }

  // Otherwise append /v1/chat/completions
  return `${url}/v1/chat/completions`;
}

// Strict JSON Schema fetch proxy for OpenAI-compatible local and remote custom endpoints (Ollama, LM Studio, vLLM, etc.)
async function callCustomEndpoint(rawUrl: string, apiKey: string, model: string, prompt: string, schema: any, signal?: AbortSignal) {
  const url = normalizeCustomEndpointUrl(rawUrl);
  console.log(`[CUSTOM AI] Sending request to normalized endpoint: ${url} (model: ${model || "default"})`);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 300000);

  if (signal) {
    if (signal.aborted) controller.abort();
    signal.addEventListener("abort", () => {
      console.log("[CUSTOM AI] Abort signal received from client. Aborting custom endpoint fetch...");
      controller.abort();
    });
  }

  try {
    const payload: any = {
      model: model || "gpt-4o-mini",
      messages: [
        { role: "user", content: prompt }
      ]
    };

    if (schema) {
      payload.response_format = {
        type: "json_schema",
        json_schema: {
          name: "rpg_response",
          strict: true,
          schema: schema
        }
      };
    }

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(apiKey ? { "Authorization": `Bearer ${apiKey}` } : {})
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`Custom endpoint error (${response.status}): ${err.slice(0, 300)}`);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || data.choices?.[0]?.text || data.response;
    if (!content) throw new Error("Invalid or empty response format from custom endpoint");

    let parsed = strictJsonParse(content);
    if (schema) {
      parsed = enforceStrictSchema(parsed, schema);
    }

    if (parsed && typeof parsed === "object") {
      parsed._modelMeta = {
        requestedModel: model || "custom",
        usedModel: model || "custom",
        wasFallback: false,
        fallbackReason: null
      };
    }
    return parsed;
  } catch (err: any) {
    if (err.name === "AbortError") {
      throw new Error(`Превышено время ожидания ответа от ${url} (таймаут 300 сек). Проверьте работу нейросети.`);
    }
    const msg = String(err?.message || err);
    if (msg.includes("ECONNREFUSED") || msg.includes("fetch failed") || msg.includes("ENOTFOUND")) {
      throw new Error(`Не удалось подключиться к серверу по адресу ${url}. Убедитесь, что ваш сервер (Ollama, LM Studio, vLLM) запущен и доступен.`);
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

// Strict JSON Schema fetch stream proxy for OpenAI-compatible local and remote custom endpoints
async function callCustomEndpointStream(
  rawUrl: string,
  apiKey: string,
  model: string,
  prompt: string,
  schema: any,
  onChunk: (text: string) => void
) {
  const url = normalizeCustomEndpointUrl(rawUrl);
  console.log(`[CUSTOM AI STREAM] Sending request to normalized endpoint: ${url} (model: ${model || "default"})`);

  let controller = new AbortController();
  let idleTimer: any = null;
  
  const resetIdleTimer = () => {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      console.warn(`[CUSTOM AI STREAM] Idle timeout of 180 seconds reached without new chunks from ${url}. Aborting...`);
      controller.abort();
    }, 180000);
  };
  
  resetIdleTimer();

  try {
    const payload: any = {
      model: model || "gpt-4o-mini",
      messages: [
        { role: "user", content: prompt }
      ],
      stream: true
    };

    if (schema) {
      payload.response_format = {
        type: "json_schema",
        json_schema: {
          name: "rpg_response",
          strict: true,
          schema: schema
        }
      };
    }

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(apiKey ? { "Authorization": `Bearer ${apiKey}` } : {})
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`Custom endpoint error (${response.status}): ${err.slice(0, 300)}`);
    }

    const reader = response.body?.getReader();
    if (!reader) throw new Error("Could not get response body reader from custom endpoint");

    const decoder = new TextDecoder();
    let accumulatedText = "";
    let buffer = "";

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        resetIdleTimer();

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          if (trimmed === "data: [DONE]") continue;

          if (trimmed.startsWith("data: ")) {
            try {
              const dataStr = trimmed.slice(6);
              const parsedLine = JSON.parse(dataStr);
              const delta = parsedLine.choices?.[0]?.delta?.content || parsedLine.choices?.[0]?.text || parsedLine.response || "";
              if (delta) {
                accumulatedText += delta;
                onChunk(delta);
              }
            } catch (e) {
              // Ignore parse errors on partial streams
            }
          } else {
            try {
              const parsedLine = JSON.parse(trimmed);
              const delta = parsedLine.choices?.[0]?.delta?.content || parsedLine.choices?.[0]?.text || parsedLine.response || parsedLine.content || "";
              if (delta) {
                accumulatedText += delta;
                onChunk(delta);
              }
            } catch {
              if (trimmed.length < 500) {
                accumulatedText += trimmed;
                onChunk(trimmed);
              }
            }
          }
        }
      }
    } finally {
      try {
        await reader.cancel();
      } catch (e) {
        // Safe ignore
      }
    }

    if (buffer.trim()) {
      const trimmed = buffer.trim();
      if (trimmed.startsWith("data: ")) {
        try {
          const dataStr = trimmed.slice(6);
          const parsedLine = JSON.parse(dataStr);
          const delta = parsedLine.choices?.[0]?.delta?.content || "";
          if (delta) {
            accumulatedText += delta;
            onChunk(delta);
          }
        } catch {}
      }
    }

    const finalContent = accumulatedText.trim();
    if (!finalContent) throw new Error("Invalid or empty response format from custom endpoint stream");

    let parsed = strictJsonParse(finalContent);
    if (schema) {
      parsed = enforceStrictSchema(parsed, schema);
    }

    if (parsed && typeof parsed === "object") {
      parsed._modelMeta = {
        requestedModel: model || "custom",
        usedModel: model || "custom",
        wasFallback: false,
        fallbackReason: null
      };
    }
    return parsed;
  } catch (err: any) {
    if (err.name === "AbortError") {
      throw new Error(`Превышено время ожидания ответа от ${url} (таймаут 180 сек). Проверьте работу нейросети.`);
    }
    const msg = String(err?.message || err);
    if (msg.includes("ECONNREFUSED") || msg.includes("fetch failed") || msg.includes("ENOTFOUND")) {
      throw new Error(`Не удалось подключиться к серверу по адресу ${url}. Убедитесь, что ваш сервер (Ollama, LM Studio, vLLM) запущен и доступен.`);
    }
    throw err;
  } finally {
    if (idleTimer) clearTimeout(idleTimer);
  }
}

// Endpoint to test custom URL reachability and model availability without CORS issues
app.post("/api/test-endpoint", async (req, res) => {
  try {
    const { endpoint, apiKey, model } = req.body;
    if (!endpoint) {
      return res.status(400).json({ ok: false, error: "Укажите URL эндпоинта" });
    }
    const normalizedUrl = normalizeCustomEndpointUrl(endpoint);
    console.log(`[TEST ENDPOINT] Testing connection to: ${normalizedUrl}`);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    try {
      const response = await fetch(normalizedUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(apiKey ? { "Authorization": `Bearer ${apiKey}` } : {})
        },
        body: JSON.stringify({
          model: model || "gpt-4o-mini",
          messages: [{ role: "user", content: "ping" }],
          max_tokens: 5
        }),
        signal: controller.signal
      });

      clearTimeout(timeout);
      if (response.ok) {
        const data = await response.json();
        const reply = data.choices?.[0]?.message?.content || data.choices?.[0]?.text || "OK";
        return res.json({ 
          ok: true, 
          normalizedUrl, 
          status: response.status, 
          reply: String(reply).slice(0, 100),
          message: "Соединение успешно установлено! Модель отвечает." 
        });
      } else {
        const errorText = await response.text();
        return res.json({ 
          ok: false, 
          normalizedUrl, 
          status: response.status, 
          error: `Сервер вернул статус ${response.status}: ${errorText.slice(0, 200)}` 
        });
      }
    } catch (fetchErr: any) {
      clearTimeout(timeout);
      const isTimeout = fetchErr.name === "AbortError" || 
                        fetchErr.cause?.code === "ETIMEDOUT" || 
                        String(fetchErr.cause).includes("Connect Timeout") ||
                        String(fetchErr).includes("timeout");
      
      let errorDesc = `Не удалось соединиться с ${normalizedUrl}: ${fetchErr?.message || fetchErr}`;
      if (isTimeout) {
        errorDesc = `Превышено время ожидания соединения (Timeout / ETIMEDOUT) к ${normalizedUrl}. Сервер не отвечает по указанному порту.`;
      } else if (fetchErr?.cause?.code === "ECONNREFUSED" || String(fetchErr).includes("ECONNREFUSED")) {
        errorDesc = `Соединение отклонено (ECONNREFUSED) по адресу ${normalizedUrl}. Порт закрыт или процесс нейросети не запущен.`;
      }

      return res.json({ 
        ok: false, 
        normalizedUrl, 
        error: errorDesc,
        causeCode: fetchErr?.cause?.code || fetchErr?.name || "UNKNOWN",
        isTimeout
      });
    }
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || String(err) });
  }
});

// Helper to map and normalize Gemini model names to active, supported models
function normalizeGeminiModel(modelName?: string): string {
  if (!modelName) return "gemini-3.8-flash";
  const m = modelName.trim().toLowerCase();
  if (m === "default" || m === "auto") {
    return "gemini-3.8-flash";
  }
  if (m === "gemini-3.1-pro") {
    return "gemini-3.1-pro-preview";
  }
  if (m === "gemini-pro" || m === "gemini-1.5-pro") {
    return "gemini-2.5-pro";
  }
  if (m === "gemini-flash" || m === "gemini-1.5-flash" || m === "gemini-2.0-flash") {
    return "gemini-2.5-flash";
  }
  return modelName.trim();
}

// Generate with fallback for Gemini models if quota / rate limit / network error is hit
async function generateWithGemini(
  ai: GoogleGenAI, 
  preferredModel: string, 
  contents: string, 
  systemInstruction: string, 
  responseSchema: any
) {
  const normalizedPreferred = normalizeGeminiModel(preferredModel);
  const fallbackModels = [
    normalizedPreferred,
    "gemini-3.8-flash",
    "gemini-flash-latest",
    "gemini-3.1-flash-lite",
    "gemini-2.5-flash"
  ].filter((m, i, arr) => arr.indexOf(m) === i); // deduplicate

  let lastError: any = null;
  let preferredModelError: string | null = null;

  for (let mIdx = 0; mIdx < fallbackModels.length; mIdx++) {
    const model = fallbackModels[mIdx];
    const maxRetries = 2;

    for (let retry = 0; retry < maxRetries; retry++) {
      try {
        console.log(`[GEMINI] (Model ${mIdx + 1}/${fallbackModels.length}, attempt ${retry + 1}) Generating with model: ${model}...`);
        
        const configObj: any = {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema,
        };
        if (model.includes("2.5")) {
          configObj.thinkingConfig = { thinkingBudget: 0 };
        }

        const response = await ai.models.generateContent({
          model,
          contents,
          config: configObj
        });
        const text = response.text?.trim();
        if (!text) {
          throw new Error(`Empty response returned from model ${model}`);
        }
        let parsed = strictJsonParse(text);
        if (responseSchema) {
          parsed = enforceStrictSchema(parsed, responseSchema);
        }
        console.log(`[GEMINI] Successfully generated response with model: ${model}`);

        if (parsed && typeof parsed === "object") {
          parsed._modelMeta = {
            requestedModel: normalizedPreferred,
            usedModel: model,
            wasFallback: model !== normalizedPreferred,
            fallbackReason: model !== normalizedPreferred ? (preferredModelError || "Исчерпан лимит квоты (429) или модель временно недоступна") : null
          };
        }
        return parsed;
      } catch (err: any) {
        lastError = err;
        const parsedErr = logGeminiDiagnosticError(
          "GEMINI GEN",
          model,
          retry + 1,
          maxRetries,
          err,
          { prompt: contents, systemInstruction, responseSchema }
        );

        if (model === normalizedPreferred && !preferredModelError) {
          preferredModelError = parsedErr.cleanMessage || String(err);
        }

        // If quota / 429 error, immediately switch to next fallback model
        if (parsedErr.isQuotaOrRateLimit) {
          console.warn(`[GEMINI] Quota exhausted or rate limited on ${model}. Switching to fallback model...`);
          break;
        }

        // If invalid argument (400), log diagnostic and switch to next fallback model
        if (parsedErr.isInvalidArgument) {
          console.warn(`[GEMINI] Invalid argument error encountered on model ${model}. Switching to fallback model...`);
          break;
        }

        // If model not found or unsupported, switch immediately to next fallback model
        if (parsedErr.isModelNotFound) {
          console.warn(`[GEMINI] Model ${model} not found or unsupported. Switching to fallback model...`);
          break;
        }

        // Transient network/fetch error or overloaded 503: retry with delay before moving to fallback model
        if (retry < maxRetries - 1 && parsedErr.isTransientNetworkOrServer) {
          console.log("[GEMINI] Transient network issue encountered. Retrying in 1.5s...");
          await new Promise(resolve => setTimeout(resolve, 1500));
          continue;
        }

        // Otherwise break out of retries to try next model in fallbackModels
        break;
      }
    }
  }

  // Extract cleanest message possible from error
  const primaryNote = preferredModelError ? `[Запрос к модели "${normalizedPreferred}" завершился ошибкой: ${preferredModelError}]. ` : "";
  const lastNote = `[Резервная модель "${fallbackModels[fallbackModels.length - 1]}" также вернула ошибку: ${lastError?.message || lastError}].`;
  throw new Error(`${primaryNote}Все доступные модели Gemini были опробованы. ${lastNote}`);
}

// Generate with fallback and stream chunks for Gemini models
async function generateWithGeminiStream(
  ai: GoogleGenAI, 
  preferredModel: string, 
  contents: string, 
  systemInstruction: string, 
  responseSchema: any,
  onChunk: (text: string) => void
) {
  const normalizedPreferred = normalizeGeminiModel(preferredModel);
  const fallbackModels = [
    normalizedPreferred,
    "gemini-3.8-flash",
    "gemini-flash-latest",
    "gemini-3.1-flash-lite",
    "gemini-2.5-flash"
  ].filter((m, i, arr) => arr.indexOf(m) === i);

  let lastError: any = null;
  let preferredModelError: string | null = null;

  for (let mIdx = 0; mIdx < fallbackModels.length; mIdx++) {
    const model = fallbackModels[mIdx];
    const maxRetries = 2;

    for (let retry = 0; retry < maxRetries; retry++) {
      try {
        console.log(`[GEMINI STREAM] (Model ${mIdx + 1}/${fallbackModels.length}, attempt ${retry + 1}) Streaming with model: ${model}...`);
        
        const configObj: any = {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema,
        };
        if (model.includes("2.5")) {
          configObj.thinkingConfig = { thinkingBudget: 0 };
        }

        const responseStream = await ai.models.generateContentStream({
          model,
          contents,
          config: configObj
        });

        let fullText = "";
        for await (const chunk of responseStream) {
          const chunkText = chunk.text || "";
          if (chunkText) {
            fullText += chunkText;
            onChunk(chunkText);
          }
        }

        const text = fullText.trim();
        if (!text) {
          throw new Error(`Empty response returned from model ${model}`);
        }
        let parsed = strictJsonParse(text);
        if (responseSchema) {
          parsed = enforceStrictSchema(parsed, responseSchema);
        }
        console.log(`[GEMINI STREAM] Successfully streamed and parsed response with model: ${model}`);

        if (parsed && typeof parsed === "object") {
          parsed._modelMeta = {
            requestedModel: normalizedPreferred,
            usedModel: model,
            wasFallback: model !== normalizedPreferred,
            fallbackReason: model !== normalizedPreferred ? (preferredModelError || "Исчерпан лимит квоты (429) или модель временно недоступна") : null
          };
        }
        return parsed;
      } catch (err: any) {
        lastError = err;
        const parsedErr = logGeminiDiagnosticError(
          "GEMINI STREAM",
          model,
          retry + 1,
          maxRetries,
          err,
          { prompt: contents, systemInstruction, responseSchema }
        );

        if (model === normalizedPreferred && !preferredModelError) {
          preferredModelError = parsedErr.cleanMessage || String(err);
        }

        if (parsedErr.isQuotaOrRateLimit) {
          console.warn(`[GEMINI STREAM] Quota exhausted or rate limited on ${model}. Switching to fallback model...`);
          break;
        }

        if (parsedErr.isInvalidArgument) {
          console.warn(`[GEMINI STREAM] Invalid argument error encountered on model ${model}. Switching to fallback model...`);
          break;
        }

        if (parsedErr.isModelNotFound) {
          console.warn(`[GEMINI STREAM] Model ${model} not found or unsupported. Switching to fallback model...`);
          break;
        }

        if (retry < maxRetries - 1 && parsedErr.isTransientNetworkOrServer) {
          console.log("[GEMINI STREAM] Transient network issue encountered. Retrying in 1.5s...");
          await new Promise(resolve => setTimeout(resolve, 1500));
          continue;
        }

        break;
      }
    }
  }

  const primaryNote = preferredModelError ? `[Запрос к модели "${normalizedPreferred}" завершился ошибкой: ${preferredModelError}]. ` : "";
  const lastNote = `[Резервная модель "${fallbackModels[fallbackModels.length - 1]}" также вернула ошибку: ${lastError?.message || lastError}].`;
  throw new Error(`${primaryNote}Все доступные модели Gemini были опробованы. ${lastNote}`);
}

// Функция для автоматического исправления несоответствий пола, имени, описания и booruTags персонажей
function fixCharacterGenderConsistency(result: any, isRussian: boolean): any {
  if (!result || typeof result !== "object") return result;

  const charactersList = [];
  if (result.characters && typeof result.characters === "object") {
    if (Array.isArray(result.characters)) {
      charactersList.push(...result.characters);
    } else {
      charactersList.push(...Object.values(result.characters));
    }
  }
  if (result.player && typeof result.player === "object") {
    charactersList.push(result.player);
  }

  const femaleMarkers = [
    "она", "ее", "ей", "ею", "ней", "была", "хотела", "могла", "делала", "жила",
    "дочь", "сестра", "мать", "женщина", "девушка", "женский", "стражница",
    "трактирщица", "волшебница", "воительница", "жрица", "королева", "принцесса",
    "female", "she", "her", "girl", "woman"
  ];

  const maleMarkers = [
    "он", "его", "ему", "им", "нем", "был", "хотел", "мог", "делал", "жил",
    "сын", "брат", "отец", "мужчина", "парень", "мужской", "стражник",
    "трактирщик", "волшебник", "воин", "жрец", "король", "принц",
    "male", "he", "him", "boy", "man"
  ];

  charactersList.forEach((char: any) => {
    if (!char || typeof char !== "object") return;

    let genderStr = String(char.gender || "").toLowerCase();
    let booru = String(char.booruTags || "").toLowerCase();
    let desc = String(char.description || "").toLowerCase();
    let bio = "";
    if (char.backstory && typeof char.backstory === "object") {
      bio = Object.values(char.backstory).join(" ").toLowerCase();
    }

    // Считаем маркеры пола в описании и предыстории
    let femaleScore = 0;
    let maleScore = 0;

    femaleMarkers.forEach(m => {
      const regex = new RegExp(`\\b${m}\\b|${m}`, 'g');
      femaleScore += (desc.match(regex) || []).length;
      femaleScore += (bio.match(regex) || []).length;
    });

    maleMarkers.forEach(m => {
      const regex = new RegExp(`\\b${m}\\b|${m}`, 'g');
      maleScore += (desc.match(regex) || []).length;
      maleScore += (bio.match(regex) || []).length;
    });

    // Очевидные теги
    const hasFemaleTag = booru.includes("1girl") || booru.includes("female") || booru.includes("woman");
    const hasMaleTag = booru.includes("1boy") || booru.includes("male") || booru.includes("man");

    if (hasFemaleTag) femaleScore += 20;
    if (hasMaleTag) maleScore += 20;

    // Определяем истинный пол на основе консенсуса
    let inferredGender = "";
    if (femaleScore > maleScore && femaleScore > 3) {
      inferredGender = isRussian ? "Женский" : "Female";
    } else if (maleScore > femaleScore && maleScore > 3) {
      inferredGender = isRussian ? "Мужской" : "Male";
    }

    // Если текущий пол конфликтует со свидетельствами или отсутствует
    if (inferredGender) {
      const currentIsMale = genderStr.includes("муж") || genderStr.includes("male") || genderStr.includes("boy");
      const currentIsFemale = genderStr.includes("жен") || genderStr.includes("female") || genderStr.includes("girl");

      const inferredIsFemale = inferredGender.toLowerCase().includes("жен") || inferredGender.toLowerCase().includes("female");
      const inferredIsMale = inferredGender.toLowerCase().includes("муж") || inferredGender.toLowerCase().includes("male");

      if ((inferredIsFemale && currentIsMale) || (inferredIsMale && currentIsFemale) || !char.gender) {
        console.log(`[GENDER CORRECTION] Changing gender of character ${char.name || char.id} from "${char.gender}" to "${inferredGender}" based on backstory and tags.`);
        char.gender = inferredGender;
      }
    }

    // Синхронизируем booruTags с финальным полом
    genderStr = String(char.gender || "").toLowerCase();
    const finalIsFemale = genderStr.includes("жен") || genderStr.includes("female") || genderStr.includes("girl");
    const finalIsMale = genderStr.includes("муж") || genderStr.includes("male") || genderStr.includes("boy");

    let tagsList = booru.split(",").map(t => t.trim()).filter(Boolean);

    if (finalIsFemale) {
      // Убираем мужские теги, добавляем женские
      tagsList = tagsList.filter(t => t !== "1boy" && t !== "male" && t !== "man" && t !== "handsome");
      if (!tagsList.includes("1girl")) tagsList.unshift("1girl");
      if (!tagsList.includes("female")) tagsList.push("female");
    } else if (finalIsMale) {
      // Убираем женские теги, добавляем мужские
      tagsList = tagsList.filter(t => t !== "1girl" && t !== "female" && t !== "woman" && t !== "waifu");
      if (!tagsList.includes("1boy")) tagsList.unshift("1boy");
      if (!tagsList.includes("male")) tagsList.push("male");
    }

    char.booruTags = tagsList.join(", ");
  });

  return result;
}

// Карта перевода наименований полей JSON-схемы на русский язык для локальных Нейросетей (Gemma/Llama)
const SCHEMA_KEY_TRANSLATIONS_RU: Record<string, string> = {
  description: "описание_на_русском",
  name: "имя_или_название_на_русском",
  summary: "краткая_выжимка_на_русском",
  narrative: "художественное_повествование_на_русском",
  worldContext: "контекст_и_вступление_в_мир_на_русском",
  lore: "история_и_лор_мира",
  worldName: "название_мира_на_русском",
  originalPrompt: "исходный_запрос",
  history: "хроника_истории_на_русском",
  preHistory: "древняя_предыстория_на_русском",
  specialMechanics: "особые_механики_мира_на_русском",
  worldDangers: "опасности_мира_на_русском",
  commonKnowledge: "общеизвестные_факты_на_русском",
  publicPreferences: "общественные_предпочтения_на_русском",
  races: "расы_мира",
  factions: "фракции_мира",
  eras: "эпохи_истории",
  deities: "божества_и_высшие_силы",
  quests: "квесты_и_задания",
  glossary: "глоссарий_терминов",
  timelineEvents: "хроника_событий",
  physicalTraits: "физические_черты_на_русском",
  traits: "черты_и_особенности_на_русском",
  culturalTraits: "культурные_особенности_на_русском",
  subRaces: "подрасы",
  alignment: "мировоззрение_на_русском",
  reputationWithPlayer: "репутация_с_игроком",
  laws: "законы_и_кодекс_на_русском",
  allies: "союзники",
  rivals: "соперники",
  foundingEraId: "id_эпохи_основания",
  foundingYear: "год_основания",
  motto: "девиз_на_русском",
  goals: "цели_на_русском",
  influence: "влияние_на_русском",
  atmosphere: "атмосфера_локации_на_русском",
  secrets: "тайны_и_секреты_на_русском",
  player: "персонаж_игрока",
  characters: "персонажи_мира",
  locations: "локации_мира",
  items: "предметы_и_артефакты",
  gender: "пол_на_русском",
  race: "раса_персонажа_на_русском",
  appearance: "подробная_внешность_на_русском",
  clothing: "одежда_и_экипировка_на_русском",
  backstory: "предыстория_персонажа_на_русском",
  personality: "характер_и_личность_на_русском",
  motives: "скрытые_мотивы_на_русском",
  speechStyle: "стиль_речи_на_русском",
  archetype: "архетип_на_русском",
  role: "роль_в_мире_на_русском",
  booruTags: "визуальные_теги_booruTags",
  actionResult: "результат_действия_на_русском",
  diceRoll: "бросок_кубиков",
  stateChanges: "изменения_состояния",
  suggestedActions: "предлагаемые_действия_на_русском",
  consequences: "последствия_на_русском",
  soundEffectPrompt: "звуковой_эффект",
  visualPrompt: "визуальный_промпт",
  paragraph1_setting: "абзац_1_сеттинг_на_русском",
  paragraph2_tensions: "абзац_2_эпоха_и_культура_на_русском",
  paragraph3_conflict: "абзац_3_тайны_и_конфликт_на_русском",
  paragraph4_starting_location: "абзац_4_стартовая_локация_на_русском",
  paragraph5_hero_situation: "абзац_5_завязка_героя_на_русском",
  chapter1_dawn: "глава_1_сотворение_на_русском",
  chapter2_cataclysm: "глава_2_катаклизм_на_русском",
  chapter3_dark_ages: "глава_3_темные_века_на_русском",
  chapter4_modern_conflicts: "глава_4_новейшая_история_на_русском",
  roleplayAudit: "ролевой_аудит_безопасности_на_русском",
  reasoning: "ход_мыслей_ведущего_на_русском",
  callToAction: "призыв_к_действию_на_русском",
  skillChecks: "проверки_навыков",
  isGameOver: "конец_игры",
  gameOverReason: "причина_конца_игры"
};

// Построение обратной карты наименований
const REVERSE_KEY_MAP_RU: Record<string, string> = {};
for (const [enKey, ruKey] of Object.entries(SCHEMA_KEY_TRANSLATIONS_RU)) {
  REVERSE_KEY_MAP_RU[ruKey] = enKey;
}

function cleanKey(k: string): string {
  return String(k || "").toLowerCase().replace(/[\s_\-\.\,\:\"\']+/g, "");
}

// Очищенная база знаний ключей для сопоставления любых вариаций ответа ИИ
const CLEAN_REVERSE_KEY_MAP_RU: Record<string, string> = {};

for (const [enKey, ruKey] of Object.entries(SCHEMA_KEY_TRANSLATIONS_RU)) {
  CLEAN_REVERSE_KEY_MAP_RU[cleanKey(ruKey)] = enKey;
  CLEAN_REVERSE_KEY_MAP_RU[cleanKey(enKey)] = enKey;
}

// Расширенные синонимы для ключевых полей
const SYNONYM_MAP: Record<string, string[]> = {
  narrative: [
    "художественноеповествованиенарусском",
    "художественноеповествование",
    "повествованиенарусском",
    "повествование",
    "художественныйтекст",
    "художественноеописание",
    "нарратив",
    "текстистории",
    "описаниедействия",
    "события",
    "сюжетноеописание",
    "описание"
  ],
  roleplayAudit: [
    "ролевойаудитбезопасностинарусском",
    "ролевойаудит",
    "аудитролевойигры",
    "ролевойаудитбезопасности",
    "аудитбезопасности",
    "безопасностьии",
    "roleplayaudit"
  ],
  reasoning: [
    "ходмыслейведущегонарусском",
    "ходмыслейведущего",
    "ходмыслей",
    "размышленияведущего",
    "причинарешения",
    "логикаии",
    "разумныевыводы"
  ],
  callToAction: [
    "призывкдействиюнарусском",
    "призывкдействию",
    "крючокистории",
    "вопроскраку",
    "вопроскигроку",
    "действиеигрока"
  ],
  suggestedActions: [
    "предлагаемыедействиянарусском",
    "предлагаемыедействия",
    "вариантыдействий",
    "возможныедействия"
  ],
  stateChanges: [
    "изменениясостояния",
    "изменениявмире",
    "мутациисостояния"
  ],
  hiddenRolls: [
    "броскикубиков",
    "скрытыеброски",
    "результатыбросков"
  ]
};

for (const [canonicalKey, synonyms] of Object.entries(SYNONYM_MAP)) {
  for (const syn of synonyms) {
    CLEAN_REVERSE_KEY_MAP_RU[cleanKey(syn)] = canonicalKey;
  }
}

// Рекурсивный перевод ключей схемы и внедрение строгих указаний языка
function localizeAndTranslateSchema(schema: any, isRussian: boolean, translateKeys: boolean = true): any {
  if (!schema || typeof schema !== "object") return schema;
  if (Array.isArray(schema)) {
    return schema.map(item => localizeAndTranslateSchema(item, isRussian, translateKeys));
  }

  const out: any = {};

  for (const [k, v] of Object.entries(schema)) {
    if (k === "properties" && typeof v === "object" && v !== null) {
      out.properties = {};
      for (const [propKey, propVal] of Object.entries(v as any)) {
        const newPropKey = (isRussian && translateKeys) ? (SCHEMA_KEY_TRANSLATIONS_RU[propKey] || propKey) : propKey;
        out.properties[newPropKey] = localizeAndTranslateSchema(propVal, isRussian, translateKeys);
      }
    } else if (k === "required" && Array.isArray(v)) {
      out.required = v.map(reqKey => (isRussian && translateKeys) ? (SCHEMA_KEY_TRANSLATIONS_RU[reqKey] || reqKey) : reqKey);
    } else if (k === "description" && typeof v === "string") {
      out[k] = v;
    } else if (typeof v === "object" && v !== null) {
      out[k] = localizeAndTranslateSchema(v, isRussian, translateKeys);
    } else {
      out[k] = v;
    }
  }

  return out;
}

function findMatchingEnglishKey(ruKey: string): string | null {
  if (REVERSE_KEY_MAP_RU[ruKey]) return REVERSE_KEY_MAP_RU[ruKey];
  const ck = cleanKey(ruKey);
  if (CLEAN_REVERSE_KEY_MAP_RU[ck]) return CLEAN_REVERSE_KEY_MAP_RU[ck];
  
  const lower = ruKey.toLowerCase();
  
  if (lower.includes("аудит") || lower.includes("audit")) return "roleplayAudit";
  if (lower.includes("повествован") || lower.includes("рассказ") || lower.includes("нарратив")) return "narrative";
  if (lower.includes("мысл") || lower.includes("размышл") || lower.includes("reasoning")) return "reasoning";
  if (lower.includes("призыв") || lower.includes("крючок") || lower.includes("вопрос")) return "callToAction";
  if (lower.includes("описание")) return "description";
  if (lower.includes("имя") || lower.includes("название")) return "name";
  if (lower.includes("вступи") || lower.includes("контекст")) return "worldContext";
  if (lower.includes("история") || lower.includes("хроника")) return "history";
  if (lower.includes("предыстория")) return "backstory";
  if (lower.includes("внешность")) return "appearance";
  if (lower.includes("одежда") || lower.includes("экипировка")) return "clothing";
  if (lower.includes("пол_")) return "gender";
  if (lower.includes("раса_")) return "race";
  if (lower.includes("характер")) return "personality";
  if (lower.includes("мотив")) return "motives";
  if (lower.includes("выжимка") || lower.includes("итог")) return "summary";
  if (lower.includes("персонаж_игрока") || lower.includes("игрок")) return "player";
  if (lower.includes("персонажи")) return "characters";
  if (lower.includes("локации")) return "locations";
  if (lower.includes("предметы")) return "items";
  if (lower.includes("фракции")) return "factions";
  if (lower.includes("расы")) return "races";
  if (lower.includes("запрос")) return "originalPrompt";
  if (lower.includes("действие") || lower.includes("действия")) return "suggestedActions";
  if (lower.includes("последствия")) return "consequences";
  if (lower.includes("атмосфера")) return "atmosphere";
  if (lower.includes("секрет") || lower.includes("тайн")) return "secrets";
  if (lower.includes("девиз")) return "motto";
  if (lower.includes("цели")) return "goals";
  if (lower.includes("влияние")) return "influence";
  
  return null;
}

// Ожидаемые канонические ключи по типам ответа (СТРОГИЙ ПОРЯДОК ГЕНЕРАЦИИ ДЛЯ ЛОГИКИ)
const ACTION_RESPONSE_EXPECTED_KEYS = [
  "reasoning",
  "roleplayAudit",
  "hiddenRolls",
  "skillChecks",
  "stateChanges",
  "narrative",
  "narrativeBlocks",
  "callToAction",
  "suggestedActions",
  "isGameOver",
  "gameOverReason"
];

const WORLD_GEN_EXPECTED_KEYS = [
  "worldContext",
  "worldDate",
  "lore",
  "player",
  "locations",
  "characters",
  "items",
  "factions",
  "races",
  "deities",
  "eras",
  "timelineEvents",
  "npcRelationships",
  "characterRelations",
  "quests",
  "glossary",
  "specialMechanics",
  "worldDangers",
  "commonKnowledge",
  "publicPreferences",
  "roleplayAudit",
  "summary"
];

// Рекурсивное восстановление русскоязычных ключей из сгенерированного ответа в канонические англоязычные ключи + детекция неиспользованных полей
function normalizeRussianJsonResult(data: any, expectedKeys: string[] = []): any {
  if (data === null || data === undefined) return data;

  const unusedFieldsSet = new Set<string>();
  const expectedSet = new Set(expectedKeys);

  function normalizeRec(obj: any, isTopLevel: boolean): any {
    if (obj === null || obj === undefined) return obj;
    if (Array.isArray(obj)) {
      return obj.map(item => normalizeRec(item, false));
    }
    if (typeof obj === "object") {
      const normalized: any = {};
      for (const [k, v] of Object.entries(obj)) {
        if (k.startsWith("_")) {
          normalized[k] = v;
          continue;
        }

        const canonicalKey = REVERSE_KEY_MAP_RU[k] || findMatchingEnglishKey(k) || k;

        if (isTopLevel && expectedSet.size > 0 && !expectedSet.has(canonicalKey)) {
          console.warn(`⚠️ [UNUSED / UNMAPPED JSON FIELD]: AI returned unrecognized field "${k}" (mapped as "${canonicalKey}"). It will be logged in warnings and stored in raw metadata.`);
          unusedFieldsSet.add(k);
        }

        normalized[canonicalKey] = normalizeRec(v, false);
      }
      return normalized;
    }
    return obj;
  }

  const result = normalizeRec(data, true);
  if (unusedFieldsSet.size > 0) {
    result._unusedFields = Array.from(unusedFieldsSet);
    console.warn(`⚠️ [WARNING SUMMARY] Unmapped/unused JSON fields from AI:`, result._unusedFields);
  }

  return result;
}

// Fast initial world generation schema: creates starting context, player, starting location, 1-2 NPCs, and starter item immediately.
function getRestructuredSchema(isRussian: boolean): any {
  return {
    type: Type.OBJECT,
    properties: {
      worldContext: {
        type: Type.OBJECT,
        properties: {
          paragraph1_setting: {
            type: Type.STRING,
            description: isRussian
              ? "Абзац 1: Глубокое художественное описание сеттинга, ландшафтов, природы и общей атмосферы этого мира."
              : "Paragraph 1: Immersive description of setting, landscapes, nature, and general atmosphere."
          },
          paragraph2_tensions: {
            type: Type.STRING,
            description: isRussian
              ? "Абзац 2: Текущая эпоха, государственное устройство, верования и нравы жителей."
              : "Paragraph 2: Current era, societal structure, beliefs, and customs."
          },
          paragraph3_conflict: {
            type: Type.STRING,
            description: isRussian
              ? "Абзац 3: Главная тайна мира, центральный конфликт или древняя угроза."
              : "Paragraph 3: Central conflict, grand mystery, or looming threat."
          },
          paragraph4_starting_location: {
            type: Type.STRING,
            description: isRussian
              ? "Абзац 4: Сенсорные детали стартовой точки игры (звуки, запахи, освещение, погода в месте, где очнется игрок)."
              : "Paragraph 4: Sensory details of the starting point (sounds, smells, lighting, weather)."
          },
          paragraph5_hero_situation: {
            type: Type.STRING,
            description: isRussian
              ? "Абзац 5: Непосредственная завязка игры для нашего главного героя (где и как он очнулся, поза, одежда, мысли)."
              : "Paragraph 5: Immediate game setup/starting situation for the main hero."
          }
        },
        required: ["paragraph1_setting", "paragraph2_tensions", "paragraph3_conflict", "paragraph4_starting_location", "paragraph5_hero_situation"]
      },
      worldDate: {
        type: Type.OBJECT,
        properties: {
          era: { type: Type.STRING, description: "Name of current era" },
          year: { type: Type.INTEGER, description: "Current year" },
          monthName: { type: Type.STRING, description: "Name of current month" },
          day: { type: Type.INTEGER, description: "Day 1-30" },
          timeOfDay: { type: Type.STRING, description: "e.g. Рассвет, День, Закат, Ночь" },
          hour: { type: Type.INTEGER, description: "Hour 0-23" }
        },
        required: ["era", "year", "monthName", "day", "timeOfDay", "hour"]
      },
      lore: {
        type: Type.OBJECT,
        properties: {
          worldName: { type: Type.STRING, description: "Name of the world or realm" },
          originalPrompt: { type: Type.STRING, description: "Original prompt" },
          lore: { type: Type.STRING, description: "Brief overview of core world facts" }
        },
        required: ["worldName", "originalPrompt", "lore"]
      },
      player: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING, description: "player_hero" },
          name: { type: Type.STRING, description: "Name of protagonist" },
          gender: { type: Type.STRING, description: "Gender of protagonist" },
          race: { type: Type.STRING, description: "Race/lineage" },
          appearance: { type: Type.STRING, description: "Physical appearance" },
          clothing: { type: Type.STRING, description: "Starting outfit" },
          backstory: { type: Type.STRING, description: "Hero's background" },
          stats: {
            type: Type.OBJECT,
            properties: {
              hp: { type: Type.INTEGER },
              maxHp: { type: Type.INTEGER },
              stamina: { type: Type.INTEGER }
            },
            required: ["hp", "maxHp", "stamina"]
          },
          statuses: { type: Type.ARRAY, items: { type: Type.STRING } },
          locationId: { type: Type.STRING, description: "id of starting location, e.g. loc_1" }
        },
        required: ["id", "name", "gender", "race", "appearance", "clothing", "backstory", "stats", "locationId"]
      },
      locations: {
        type: Type.ARRAY,
        description: "1-2 initial locations (including starting location where player awakens)",
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            name: { type: Type.STRING },
            description: { type: Type.STRING },
            preHistory: { type: Type.STRING },
            connections: { type: Type.ARRAY, items: { type: Type.STRING } }
          },
          required: ["id", "name", "description"]
        }
      },
      characters: {
        type: Type.ARRAY,
        description: "1-2 starting characters present at the initial location",
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            name: { type: Type.STRING },
            gender: { type: Type.STRING },
            race: { type: Type.STRING },
            description: { type: Type.STRING },
            appearance: { type: Type.STRING },
            faction: { type: Type.STRING },
            locationId: { type: Type.STRING }
          },
          required: ["id", "name", "description", "locationId"]
        }
      },
      items: {
        type: Type.ARRAY,
        description: "1-2 starting inventory/equipment items",
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            name: { type: Type.STRING },
            description: { type: Type.STRING },
            type: { type: Type.STRING },
            quantity: { type: Type.INTEGER }
          },
          required: ["id", "name", "description"]
        }
      }
    },
    required: ["worldContext", "worldDate", "lore", "player", "locations", "characters", "items"]
  };
}

// Восстановление структурированного JSON-ответа обратно в строковый формат, ожидаемый фронтендом
function restoreStructuredWorldGenResult(result: any): any {
  if (!result || typeof result !== "object") return result;

  // Восстанавливаем worldContext в единую строку из абзацев
  if (result.worldContext && typeof result.worldContext === "object") {
    const paragraphs = [
      result.worldContext.paragraph1_setting,
      result.worldContext.paragraph2_tensions,
      result.worldContext.paragraph3_conflict,
      result.worldContext.paragraph4_starting_location,
      result.worldContext.paragraph5_hero_situation
    ].filter(Boolean);
    result.worldContext = paragraphs.join("\n\n");
  }

  // Восстанавливаем lore.history в единую строку из глав
  if (result.lore && result.lore.history && typeof result.lore.history === "object") {
    const chapters = [
      result.lore.history.chapter1_dawn,
      result.lore.history.chapter2_cataclysm,
      result.lore.history.chapter3_dark_ages,
      result.lore.history.chapter4_modern_conflicts
    ].filter(Boolean);
    result.lore.history = chapters.join("\n\n");
  }

  return result;
}

// Проверка и полноценное обогащение главного героя (чтобы предотвратить "пустого игрока")
function validateAndEnrichPlayer(result: any, isRussian: boolean): any {
  if (!result || typeof result !== "object") return result;
  if (!result.player) result.player = {};

  const p = result.player;
  
  // Проверяем имя игрока
  const isDefaultName = !p.name || 
                        p.name.toLowerCase() === "player" || 
                        p.name.toLowerCase() === "игрок" || 
                        p.name.toLowerCase() === "плейер" || 
                        p.name.toLowerCase() === "исследователь" || 
                        p.name.toLowerCase() === "hero";

  if (isDefaultName) {
    p.name = isRussian ? "Алистер" : "Alistair";
  }

  // Находим стартовую локацию игрока (если не задана, берем первую из списка)
  if (!p.locationId && Array.isArray(result.locations) && result.locations.length > 0) {
    p.locationId = result.locations[0].id;
  }

  // Проверяем расу игрока (если пустая или не задана, привязываем к первой доступной расе)
  if (!p.race && Array.isArray(result.lore?.races) && result.lore.races.length > 0) {
    const firstRace = result.lore.races[0];
    p.race = firstRace.name;
    p.raceId = firstRace.id;
  } else if (!p.race) {
    p.race = isRussian ? "Человек" : "Human";
    p.raceId = "race_human";
  }

  // Если у игрока пустое описание, генерируем качественное описание на основе мира!
  if (!p.description || p.description.length < 20) {
    const worldName = result.lore?.worldName || (isRussian ? "этом таинственном мире" : "this mysterious world");
    p.description = isRussian
      ? `Опытный искатель приключений с загадочным прошлым. Судьба привела его в земли ${worldName}, чтобы исполнить древнее пророчество или найти собственную истину среди хаоса и тайн.`
      : `An experienced adventurer with a mysterious past. Fate brought them to the lands of ${worldName} to fulfill an ancient prophecy or find their own truth amidst chaos and secrets.`;
  }

  if (!p.appearance || p.appearance.length < 20) {
    p.appearance = isRussian
      ? `Статный путешественник крепкого телосложения, с умным и проницательным взглядом. Его лицо отмечено печатью долгих странствий и непоколебимой воли.`
      : `A stately traveler of strong build, with a smart and piercing gaze. Their face is marked by long travels and an unwavering will.`;
  }

  if (!p.gender) {
    p.gender = isRussian ? "Мужской" : "Male";
  }
  if (!p.bodyType) {
    p.bodyType = isRussian ? "Атлетическое" : "Athletic";
  }
  if (!p.eyeColor) {
    p.eyeColor = isRussian ? "Серый" : "Gray";
  }
  if (!p.hairColor) {
    p.hairColor = isRussian ? "Темный" : "Dark";
  }
  if (!p.clothing || p.clothing.length < 10) {
    p.clothing = isRussian
      ? "Прочный дорожный плащ, кожаный нагрудник и походная экипировка."
      : "A durable travel cloak, leather breastplate, and rugged trail gear.";
  }

  if (!p.id) {
    p.id = "player";
  }

  // Проверяем и инициализируем числовые характеристики
  if (!p.stats || typeof p.stats !== "object") {
    p.stats = {
      hp: 100,
      maxHp: 100,
      stamina: 80,
      maxStamina: 80,
      strength: 10,
      agility: 10,
      intelligence: 10,
      mana: 50,
      maxMana: 50
    };
  } else {
    p.stats.hp = p.stats.hp || 100;
    p.stats.maxHp = p.stats.maxHp || p.stats.hp || 100;
    p.stats.stamina = p.stats.stamina || 80;
    p.stats.maxStamina = p.stats.maxStamina || p.stats.stamina || 80;
    p.stats.mana = p.stats.mana || 50;
    p.stats.maxMana = p.stats.maxMana || p.stats.mana || 50;
  }

  if (!Array.isArray(p.statuses) || p.statuses.length === 0) {
    p.statuses = isRussian ? ["Полный сил", "Настороже"] : ["Full of energy", "Alert"];
  }

  return result;
}

// Принудительное проставление флага isEnriched: true для всех стартовых сущностей во избежание их донастройки
function markStartingEntitiesAsEnriched(result: any): any {
  if (!result || typeof result !== "object") return result;

  // Помечаем персонажей
  if (result.characters) {
    if (Array.isArray(result.characters)) {
      result.characters.forEach((char: any) => {
        if (char && typeof char === "object") {
          char.isEnriched = true;
        }
      });
    } else {
      Object.values(result.characters).forEach((char: any) => {
        if (char && typeof char === "object") {
          char.isEnriched = true;
        }
      });
    }
  }

  // Помечаем локации
  if (result.locations) {
    if (Array.isArray(result.locations)) {
      result.locations.forEach((loc: any) => {
        if (loc && typeof loc === "object") {
          loc.isEnriched = true;
        }
      });
    } else {
      Object.values(result.locations).forEach((loc: any) => {
        if (loc && typeof loc === "object") {
          loc.isEnriched = true;
        }
      });
    }
  }

  // Помечаем фракции
  if (result.lore && result.lore.factions) {
    if (Array.isArray(result.lore.factions)) {
      result.lore.factions.forEach((fac: any) => {
        if (fac && typeof fac === "object") {
          fac.isEnriched = true;
        }
      });
    } else {
      Object.values(result.lore.factions).forEach((fac: any) => {
        if (fac && typeof fac === "object") {
          fac.isEnriched = true;
        }
      });
    }
  }

  return result;
}

app.post("/api/generate/world", async (req, res) => {
  res.setHeader("Content-Type", "application/x-ndjson");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  try {
    const { prompt, config } = req.body;
    console.log(`[WORLD GEN] Request received. Preferred Model: ${config?.model || "default"}`);
    
    let accumulatedLength = 0;
    const onChunk = (chunkText: string) => {
      accumulatedLength += chunkText.length;
      const estimatedTokens = Math.round(accumulatedLength / 2.8);
      res.write(JSON.stringify({ type: "token", count: estimatedTokens }) + "\n");
    };

    const isEn = config?.language === "en";
    const isRussian = !isEn;

    // Генерируем глубокую структуру, переводим ключи схемы на русский и внедряем языковые ограничения
    const isCustomProvider = config?.provider === "custom";
    const targetSchema = localizeAndTranslateSchema(getRestructuredSchema(isRussian), isRussian, isCustomProvider);
    const targetJsonSchema = convertGenAiSchemaToJsonSchema(targetSchema);

    const systemInstruction = buildWorldGenSystemInstruction({
      ageRating: config?.ageRating,
      difficulty: config?.difficulty,
      nsfwMode: Boolean(config?.nsfwMode),
      isRussian
    });
    const userPrompt = buildWorldGenUserPrompt(prompt, isRussian);

    let result;
    if (config?.provider === "custom") {
      if (!config.customEndpoint) {
        res.write(JSON.stringify({ type: "error", error: "Custom endpoint URL is required" }) + "\n");
        return res.end();
      }
      result = await callCustomEndpointStream(
        config.customEndpoint, 
        config.customApiKey || "", 
        config.model || "", 
        `${systemInstruction}\n\n${userPrompt}`, 
        targetJsonSchema,
        onChunk
      );
    } else {
      const ai = new GoogleGenAI({ 
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
      });

      result = await generateWithGeminiStream(
        ai,
        config?.model || "gemini-3.8-flash",
        userPrompt,
        systemInstruction,
        targetSchema,
        onChunk
      );
    }

    if (result && typeof result === "object") {
      // 1. Нормализуем русскоязычные наименования ключей обратно в канонические англоязычные ключи TypeScript
      result = normalizeRussianJsonResult(result, WORLD_GEN_EXPECTED_KEYS);

      // 2. Восстанавливаем структурированные абзацы worldContext и истории в сплошной текст
      result = restoreStructuredWorldGenResult(result);
      
      // 3. Обеспечиваем гарантированное отсутствие пустого игрока (player)
      result = validateAndEnrichPlayer(result, isRussian);

      // 4. Исправляем консистентность пола и booruTags у всех персонажей
      result = fixCharacterGenderConsistency(result, isRussian);
      
      // 5. Помечаем все стартовые сущности как полностью обогащенные, исключая бесконечную фоновую донастройку
      result = markStartingEntitiesAsEnriched(result);

      if (!result.lore) result.lore = {};
      result.lore.originalPrompt = prompt;
    }

    res.write(JSON.stringify({ type: "result", data: result }) + "\n");
    res.end();
  } catch (error: any) {
    console.error("[WORLD GEN ERROR]:", error);
    res.write(JSON.stringify({ type: "error", error: error?.message || "Failed to generate world" }) + "\n");
    res.end();
  }
});

app.post("/api/generate/action", async (req, res) => {
  res.setHeader("Content-Type", "application/x-ndjson");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  try {
    const { action, gameState, config, ragContext } = req.body;
    console.log(`[ACTION GEN] Request received via stream. Action: "${action}"`);
    
    if (!gameState || typeof gameState !== "object") {
      res.write(JSON.stringify({ type: "error", error: "Game state is required" }) + "\n");
      return res.end();
    }

    const curLocId = gameState.player?.locationId;
    const curLoc = gameState.locations?.[curLocId] || {};
    const npcsHere = Object.values(gameState.characters || {}).filter((c: any) => c && c.locationId === curLocId && c.isAlive !== false);
    const itemsHere = Object.values(gameState.items || {}).filter((i: any) => i && i.locationId === curLocId);
    const playerInv = Object.values(gameState.items || {}).filter((i: any) => i && i.ownerId === gameState.player?.id);
    const playerEquip = gameState.player?.equipment || {};
    const dateStr = gameState.worldDate ? `${gameState.worldDate.day} ${gameState.worldDate.monthName}, ${gameState.worldDate.year} г. (${gameState.worldDate.era}), Время: ${gameState.worldDate.timeOfDay} (${gameState.worldDate.hour}:00)` : "Неизвестное время";
    const isEn = config?.language === "en";
    const isRussian = !isEn;
    const ageRating = config?.ageRating || "16+";

    const ageGuidelines = getAtmosphereGuidelines(config?.ageRating, Boolean(config?.nsfwMode), isRussian);
    const difficultyGuidelines = getDifficultyGuidelines(config?.difficulty, isRussian);

    const npcsFormatted = npcsHere.map((c: any) => {
      const rel = c.relationshipStatus ? ` [Отношения: ${c.relationshipStatus}]` : "";
      const mem = c.contextMemory ? ` (Память: "${c.contextMemory}")` : "";
      const desc = c.description ? ` — ${c.description}` : "";
      
      const aliases = Array.isArray(c.aliases) && c.aliases.length > 0
        ? ` [Другие имена/Псевдонимы/Титулы: ${c.aliases.map((a: any) => `"${a.name}" (${a.isTitle ? "титул" : "личное имя"}${a.description ? `: ${a.description}` : ""})`).join(", ")}]`
        : "";
      
      const scales = c.relationshipScales
        ? ` [Шкалы отношений с игроком (-100 до 100): Доверие: ${c.relationshipScales.trust}, Симпатия/Романтика: ${c.relationshipScales.affection}, Уважение: ${c.relationshipScales.respect}, Враждебность: ${c.relationshipScales.hostility}]`
        : "";
      
      const effects = getCharacterActiveStatusEffects(c);
      const restrictions = checkCharacterRestrictions(c);
      
      const statusNames = effects.map(e => e.name).join(", ");
      const st = statusNames ? ` [Статусы/Эффекты: ${statusNames}]` : "";
      
      const restrList: string[] = [];
      if (!restrictions.canSpeak) restrList.push("НЕ МОЖЕТ ГОВОРИТЬ СЛОВА (кляп/онемение — издает только мычание 'Ммм! Мпф-гхм!' и невербальные звуки)");
      if (!restrictions.canHear) restrList.push("НЕ СЛЫШИТ (глухота/заткнуты уши — игнорирует обращенные к нему реплики, реагирует только на прикосновения и жесты)");
      if (!restrictions.canSee) restrList.push("НЕ ВИДИТ (завязаны глаза/слепота — ориентация только на слух и осязание)");
      if (!restrictions.canUseHands) restrList.push("СВЯЗАНЫ РУКИ (не может атаковать, держать предметы или использовать оружие)");
      if (!restrictions.canMove) restrList.push("ОБЕЗДВИЖЕН (паралич/без сознания)");
      
      const restrStr = restrList.length > 0 ? ` [ОГРАНИЧЕНИЯ: ${restrList.join("; ")}]` : "";

      return `• ${c.name} (ID: ${c.id}, Фракция: ${c.faction || "Нейтрал"})${rel}${aliases}${scales}${st}${restrStr}${mem}${desc}`;
    }).join("\n") || (isRussian ? "Никого нет в этой локации" : "No characters present");

    const invFormatted = playerInv.map((i: any) => `• ${i.name} (x${i.quantity || 1}, Тип: ${i.type}${i.equipSlot ? `, Слот: ${i.equipSlot}` : ""}) — ${i.description || "Без описания"}`).join("\n") || (isRussian ? "Инвентарь пуст" : "Inventory is empty");
    const equipFormatted = Object.entries(playerEquip).filter(([_, item]: any) => Boolean(item)).map(([slot, item]: any) => `${slot}: ${typeof item === "object" ? item.name : item}`).join(", ") || (isRussian ? "Ничего не надето" : "Nothing equipped");

    const lawsFormatted = Array.isArray(curLoc.laws) && curLoc.laws.length > 0 ? curLoc.laws.join("; ") : (isRussian ? "Особые законы отсутствуют (действуют общепринятые нормы)" : "No special local laws");

    const questsFormatted = Array.isArray(gameState.lore?.quests) && gameState.lore.quests.length > 0
      ? gameState.lore.quests.map((q: any) => {
          const objs = Array.isArray(q.objectives) ? q.objectives.map((o: any) => `[${o.isCompleted ? '✓' : ' '}] ${o.text}`).join("; ") : (q.description || "");
          const stg = q.currentStage !== undefined ? `Stage ${q.currentStage}` : "";
          return `• [${q.status?.toUpperCase() || 'ACTIVE'}] ${q.title} (ID: ${q.id}) ${stg} | Objectives: ${objs}`;
        }).join("\n")
      : (isRussian ? "В журнале пока нет активных заданий" : "No active quests in journal");

    const npcRelsFormatted = Array.isArray(gameState.lore?.npcRelationships) && gameState.lore.npcRelationships.length > 0
      ? gameState.lore.npcRelationships.map((r: any) => {
          const char1 = gameState.characters[r.npc1Id]?.name || r.npc1Id;
          const char2 = gameState.characters[r.npc2Id]?.name || r.npc2Id;
          return isRussian
            ? `• ${char1} (ID: ${r.npc1Id}) и ${char2} (ID: ${r.npc2Id}): статус "${r.relationship}" (Доверие/Согласие: ${r.trustScore}/100)`
            : `• ${char1} (ID: ${r.npc1Id}) and ${char2} (ID: ${r.npc2Id}): status "${r.relationship}" (Trust: ${r.trustScore}/100)`;
        }).join("\n")
      : (isRussian ? "Связи между NPC отсутствуют или не зафиксированы" : "No NPC relationships recorded");

    const itemsHereFormatted = itemsHere.map((i: any) => `${i.name} (x${i.quantity || 1}, Тип: ${i.type})`).join(", ") || (isRussian ? "Ничего нет на земле" : "Nothing on the ground");

    const historyFormatted = gameState.history?.map((h: any) => {
      const roleName = isRussian
        ? (h.role === "player" || h.role === "user" ? "Игрок" : "Ведущий")
        : (h.role === "player" || h.role === "user" ? "Player" : "GameMaster");
      const rolls = h.hiddenRolls && h.hiddenRolls.length > 0 ? `\n[${isRussian ? "РЕЗУЛЬТАТ БРОСКА D20" : "D20 ROLL RESULT"}: ${h.hiddenRolls.join("; ")}]` : "";
      return `${roleName}: ${h.content}${rolls}`;
    }).join("\n\n") || (isRussian ? "Начало приключения" : "Beginning of adventure");

    let prompt = buildActionUserPrompt({
      dateStr,
      player: gameState.player,
      equipFormatted,
      invFormatted,
      curLocId,
      curLoc,
      lawsFormatted,
      npcsFormatted,
      npcRelsFormatted,
      itemsHereFormatted,
      questsFormatted,
      historyFormatted,
      ragContext,
      action,
      ageGuidelines,
      difficultyGuidelines,
      isRussian
    });

    if (config?.showHiddenRolls) {
      prompt += isRussian
        ? `\n\nПримечание: Включен режим 'Показывать скрытые броски' (D&D Mechanics). Если действие связано с риском или проверкой навыка, верни результат броска в 'hiddenRolls' (например: '🎲 D20 на скрытность: 14 + 3 = 17 (Успех)').`
        : `\n\nNote: 'Show hidden rolls' (D&D Mechanics) is enabled. If this action involves uncertain outcome, risk, combat, stealth, lockpicking, or persuasion, calculate a D20 check and return it in 'hiddenRolls' (e.g. '🎲 D20 Stealth: 14 + 3 = 17 (Success)').`;
    }

    // 1. D20 Roll resolution: evaluate roll BEFORE generating response
    let preActionRoll = evaluateActionDiceRoll(
      action, 
      gameState.player?.stats, 
      config?.difficulty || "normal"
    );

    if (!preActionRoll && config?.showHiddenRolls) {
      preActionRoll = rollD20("Проверка действия", 0, config?.difficulty === "hard" ? 15 : config?.difficulty === "easy" ? 8 : 12);
    }

    if (preActionRoll) {
      prompt += `\n\n${preActionRoll.systemDirective}`;
      prompt += isRussian
        ? `\n=== ПОВТОРНОЕ ПРЕДПИСАНИЕ D20 ===\nРезультат проверки: ${preActionRoll.formattedString} (${preActionRoll.outcomeText}). ВНИМАНИЕ: ведущий обязан следовать этому результату и отразить в narrative прямое следствие успеха или срыва!`
        : `\n=== D20 MANDATE REITERATION ===\nCheck outcome: ${preActionRoll.formattedString} (${preActionRoll.outcomeText}). The GM MUST adhere to this outcome and narrate direct consequences in narrative!`;
    }

    const systemInstruction = buildActionSystemInstruction({
      ageRating: config?.ageRating,
      difficulty: config?.difficulty,
      nsfwMode: Boolean(config?.nsfwMode),
      isRussian
    });

    let accumulatedLength = 0;
    const onChunk = (chunkText: string) => {
      accumulatedLength += chunkText.length;
      const estimatedTokens = Math.round(accumulatedLength / 2.8);
      res.write(JSON.stringify({ type: "token", count: estimatedTokens }) + "\n");
    };

    const isCustomProvider = config?.provider === "custom";
    const targetActionSchema = localizeAndTranslateSchema(actionResGeminiSchema, isRussian, isCustomProvider);
    const targetActionJsonSchema = convertGenAiSchemaToJsonSchema(targetActionSchema);

    let result;
    if (config?.provider === "custom") {
      if (!config.customEndpoint) {
        res.write(JSON.stringify({ type: "error", error: "Custom endpoint URL is required" }) + "\n");
        return res.end();
      }
      result = await callCustomEndpointStream(
        config.customEndpoint, 
        config.customApiKey || "", 
        config.model || "", 
        `${systemInstruction}\n\n${prompt}`, 
        targetActionJsonSchema,
        onChunk
      );
      if (result && typeof result === "object") {
        result = normalizeRussianJsonResult(result, ACTION_RESPONSE_EXPECTED_KEYS);
      }
      sanitizeActionResult(result, action, gameState);
      if (preActionRoll) {
        if (!result.hiddenRolls.includes(preActionRoll.formattedString)) {
          result.hiddenRolls.unshift(preActionRoll.formattedString);
        }
      }
      if (!isEn) {
        const translateAi = new GoogleGenAI({ 
          apiKey: process.env.GEMINI_API_KEY,
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
        });
        await translateResultToRussianIfNeeded(result, translateAi, config?.model);
      }
    } else {
      const ai = new GoogleGenAI({ 
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
      });

      result = await generateWithGeminiStream(
        ai,
        config?.model || "gemini-3.8-flash",
        prompt,
        systemInstruction,
        targetActionSchema,
        onChunk
      );

      if (result && typeof result === "object") {
        result = normalizeRussianJsonResult(result, ACTION_RESPONSE_EXPECTED_KEYS);
      }
      sanitizeActionResult(result, action, gameState);

      if (result && result._modelMeta?.wasFallback) {
        result.narrativeBlocks.unshift({
          type: "system",
          speaker: "Система ИИ",
          text: `🔄 [Автопереход]: Модель "${result._modelMeta.requestedModel}" исчерпала лимит квоты или недоступна. Запрос автоматически обработан резервной моделью "${result._modelMeta.usedModel}".`
        });
      }

      if (preActionRoll) {
        if (!result.hiddenRolls.includes(preActionRoll.formattedString)) {
          result.hiddenRolls.unshift(preActionRoll.formattedString);
        }
      }

      // Process skill checks into hiddenRolls if present
      if (result.skillChecks && result.skillChecks.length > 0) {
        for (const check of result.skillChecks) {
          const roll = Math.floor(Math.random() * 20) + 1;
          const success = roll >= check.dc;
          result.hiddenRolls.push(`🎲 ${check.skill} (DC ${check.dc}): ${roll} -> ${success ? 'Успех' : 'Провал'}`);
        }
      }

      if (!isEn) {
        await translateResultToRussianIfNeeded(result, ai, config?.model);
      }
    }

    res.write(JSON.stringify({ type: "result", data: result }) + "\n");
    res.end();
  } catch (error: any) {
    console.error("[ACTION ERROR]:", error);
    res.write(JSON.stringify({ type: "error", error: error?.message || "Failed to process action" }) + "\n");
    res.end();
  }
});

function isGarbageNarrativeText(val: any): boolean {
  if (!val || typeof val !== "string") return true;
  const lower = val.trim().toLowerCase();
  if (["false", "true", "null", "undefined", "none", "n/a", "no", "yes", "[]", "{}"].includes(lower)) return true;
  if (lower.length < 3) return true;
  return false;
}

function sanitizeStatusTag(tag: any): string | null {
  if (!tag) return null;
  let str = typeof tag === "string" ? tag : (tag?.name || tag?.status || String(tag));
  str = str.trim();
  
  // Remove trailing ": true", ": false", "= true", "= false"
  str = str.replace(/:\s*(true|false)$/i, "").replace(/=\s*(true|false)$/i, "").trim();
  
  if (isGarbageNarrativeText(str)) return null;

  const codeToRussianMap: Record<string, string> = {
    boundToElaraInt: "Связан с Эларой",
    boundToElara: "Связан с Эларой",
    playerStaminaUsed: "Расход выносливости",
    staminaUsed: "Расход выносливости",
    staminaExhausted: "Усталость",
    isBound: "Связан",
    inChains: "В оковах",
    poisoned: "Отравлен",
    stunned: "Оглушен",
    bleeding: "Кровотечение"
  };

  if (codeToRussianMap[str]) {
    return codeToRussianMap[str];
  }

  // If camelCase or code variable like "playerInChains"
  if (/^[a-zA-Z0-9_]+$/.test(str) && !/[\u0400-\u04FF]/.test(str)) {
    const words = str.replace(/([A-Z])/g, " $1").replace(/_/g, " ").trim().toLowerCase();
    return words.charAt(0).toUpperCase() + words.slice(1);
  }

  return str;
}

function sanitizeActionResult(result: any, action?: string, gameState?: any) {
  if (!result || typeof result !== "object") return;
  
  // Enforce strict boolean for roleplayAudit
  if (typeof result.roleplayAudit !== "boolean") {
    if (typeof result.roleplayAudit === "string") {
      const lowerAudit = String(result.roleplayAudit).toLowerCase().trim();
      result.roleplayAudit = lowerAudit === "true" || lowerAudit.includes("nsfw") || lowerAudit.includes("21+") || lowerAudit.includes("18+");
    } else if (typeof result.roleplayAudit === "number") {
      result.roleplayAudit = result.roleplayAudit > 0;
    } else {
      result.roleplayAudit = false;
    }
  }

  // Enforce strict token/length limit on GM reasoning (max 250 chars)
  if (typeof result.reasoning === "string" && result.reasoning.length > 250) {
    result.reasoning = result.reasoning.slice(0, 250).trim() + "...";
  }

  if (!Array.isArray(result.narrativeBlocks)) {
    if (result.narrativeBlocks && typeof result.narrativeBlocks === "string") {
      result.narrativeBlocks = [{ type: "narrator", text: result.narrativeBlocks }];
    } else {
      result.narrativeBlocks = [];
    }
  }

  // Filter out any garbage blocks (e.g. text: "false", "true", "null")
  result.narrativeBlocks = result.narrativeBlocks.filter((b: any) => {
    if (!b || typeof b !== "object") return false;
    return !isGarbageNarrativeText(b.text);
  });

  // Filter main narrative if it contains garbage text like "false"
  if (isGarbageNarrativeText(result.narrative)) {
    console.warn(`⚠️ [GARBAGE REJECTION] Overwriting literal garbage narrative "${result.narrative}"`);
    result.narrative = "";
  }

  // Rescue narrative from unmapped text fields if result.narrative is empty
  if ((!result.narrative || typeof result.narrative !== "string" || !result.narrative.trim())) {
    // Check if any property in result (or in _unusedFields) contains long text
    for (const [k, v] of Object.entries(result)) {
      if (!k.startsWith("_") && typeof v === "string" && !isGarbageNarrativeText(v) && v.length > 15 && k !== "reasoning" && k !== "roleplayAudit" && k !== "callToAction") {
        console.warn(`⚠️ [NARRATIVE RESCUE] Rescued narrative text from unmapped field "${k}": "${v.slice(0, 50)}..."`);
        result.narrative = v;
        break;
      }
    }
  }

  // Rescue misplaced top-level NPC actions or options and ensure they are added to the visible main narrative
  for (const key of Object.keys(result)) {
    if (!key.startsWith("_") && (key.toLowerCase().includes("npcaction") || key.toLowerCase().includes("actiontaken") || key.toLowerCase().includes("playeroption"))) {
      const val = result[key];
      if (typeof val === "string" && !isGarbageNarrativeText(val) && val.trim() && result.narrative && !result.narrative.includes(val.trim())) {
        console.warn(`⚠️ [NARRATIVE RESCUE] Appending misplaced NPC action text from field "${key}" to main narrative so player sees it.`);
        result.narrative += `\n\n${val.trim()}`;
      } else if (Array.isArray(val)) {
        for (const item of val) {
          const itemStr = typeof item === "string" ? item : (item?.text || item?.actionTaken || item?.action || "");
          if (itemStr && typeof itemStr === "string" && !isGarbageNarrativeText(itemStr) && itemStr.trim() && result.narrative && !result.narrative.includes(itemStr.trim())) {
            result.narrative += `\n\n${itemStr.trim()}`;
          }
        }
      }
    }
  }

  // Reconstruction attempt if narrative is STILL empty after all rescue attempts
  if (!result.narrative || !result.narrative.trim()) {
    // Attempt A: Construct from npcAutonomousActions if present
    if (result.stateChanges?.npcAutonomousActions && Array.isArray(result.stateChanges.npcAutonomousActions)) {
      const npcText = result.stateChanges.npcAutonomousActions
        .map((a: any) => {
          if (!a) return "";
          const npc = gameState?.characters?.[a.npcId];
          const name = npc?.name || a.npcId || "Персонаж";
          const act = a.actionTaken ? ` ${a.actionTaken}` : "";
          const out = a.outcome ? `: ${a.outcome}` : "";
          return `${name}${act}${out}.`;
        })
        .filter(Boolean)
        .join(" ");
      if (npcText && npcText.length > 10) {
        console.warn(`⚠️ [NARRATIVE RECONSTRUCTION] Constructed narrative from npcAutonomousActions: "${npcText}"`);
        result.narrative = npcText;
      }
    }

    // Attempt B: Ultimate Fallback narrative based on action outcome
    if (!result.narrative || !result.narrative.trim()) {
      const rollsSummary = Array.isArray(result.hiddenRolls) && result.hiddenRolls.length > 0
        ? ` (${result.hiddenRolls.join("; ")})`
        : "";
      result.narrative = `Вы предпринимаете попытку сбросить цепи и дать отпор${rollsSummary}. События вокруг стремительно развиваются, создавая напряженную обстановку. Вы продолжаете бороться в сложившихся обстоятельствах.`;
      console.warn(`⚠️ [NARRATIVE FALLBACK] Generated fallback narrative: "${result.narrative}"`);
    }
  }

  // Sync narrative and narrativeBlocks
  if (result.narrative && typeof result.narrative === "string" && result.narrative.trim()) {
    if (result.narrativeBlocks.length === 0) {
      result.narrativeBlocks = [{ type: "narrator", text: result.narrative.trim() }];
    }
  } else if (result.narrativeBlocks.length > 0) {
    result.narrative = result.narrativeBlocks.map((b: any) => b.text || "").filter(Boolean).join("\n\n");
  }

  // Sanitize player and NPC status tags in stateChanges
  if (result.stateChanges && typeof result.stateChanges === "object") {
    if (Array.isArray(result.stateChanges.playerStatusesAdded)) {
      result.stateChanges.playerStatusesAdded = result.stateChanges.playerStatusesAdded
        .map(sanitizeStatusTag)
        .filter(Boolean);
    }
    if (Array.isArray(result.stateChanges.playerStatusesRemoved)) {
      result.stateChanges.playerStatusesRemoved = result.stateChanges.playerStatusesRemoved
        .map(sanitizeStatusTag)
        .filter(Boolean);
    }
    if (Array.isArray(result.stateChanges.characterStatusUpdates)) {
      for (const update of result.stateChanges.characterStatusUpdates) {
        if (update && typeof update === "object") {
          if (Array.isArray(update.statusesAdded)) {
            update.statusesAdded = update.statusesAdded.map(sanitizeStatusTag).filter(Boolean);
          }
          if (Array.isArray(update.statusesRemoved)) {
            update.statusesRemoved = update.statusesRemoved.map(sanitizeStatusTag).filter(Boolean);
          }
        }
      }
    }
  }

  if (!Array.isArray(result.hiddenRolls)) {
    if (result.hiddenRolls && typeof result.hiddenRolls === "string") {
      result.hiddenRolls = [result.hiddenRolls];
    } else {
      result.hiddenRolls = [];
    }
  }

  // Robust extraction and normalization of suggestedActions
  let rawSuggestions = result.suggestedActions || result.suggested_actions || result.actions || result.suggestedOptions || result.suggested_options;
  
  if (!Array.isArray(rawSuggestions)) {
    if (typeof rawSuggestions === "string" && rawSuggestions.trim()) {
      rawSuggestions = [rawSuggestions.trim()];
    } else if (rawSuggestions && typeof rawSuggestions === "object") {
      if (Array.isArray(rawSuggestions.actions)) {
        rawSuggestions = rawSuggestions.actions;
      } else if (Array.isArray(rawSuggestions.suggested_actions)) {
        rawSuggestions = rawSuggestions.suggested_actions;
      } else {
        rawSuggestions = Object.values(rawSuggestions)
          .filter((v: any) => v && (typeof v === "string" || typeof v === "number"))
          .map((v: any) => String(v).trim());
      }
    } else {
      rawSuggestions = [];
    }
  }

  result.suggestedActions = (rawSuggestions as any[])
    .map((item: any) => typeof item === "string" ? item : (item?.text || item?.action || String(item)))
    .filter((str: string) => str && str.trim().length > 0);

  // Sync snake_case alias for raw inspection
  result.suggested_actions = result.suggestedActions;

  // Rewrite any suggested actions that incorrectly offer "travel to NPC name" instead of location or interaction
  if (gameState && gameState.locations && gameState.characters && Array.isArray(result.suggestedActions)) {
    result.suggestedActions = sanitizeSuggestedActions(result.suggestedActions, gameState.locations, gameState.characters);
    result.suggested_actions = result.suggestedActions;
  }

  // Guarantee non-empty suggestedActions if model output [] or truncated
  if (!Array.isArray(result.suggestedActions) || result.suggestedActions.length < 2) {
    const fallbacks: string[] = Array.isArray(result.suggestedActions) ? [...result.suggestedActions] : [];
    if (gameState && gameState.characters) {
      const npcs = Object.values(gameState.characters) as any[];
      if (npcs.length > 0 && npcs[0]?.name) {
        const npcAct = `Заговорить с ${npcs[0].name}`;
        if (!fallbacks.includes(npcAct)) fallbacks.push(npcAct);
      }
    }
    if (!fallbacks.includes("Осмотреться по сторонам и оценить обстановку")) {
      fallbacks.push("Осмотреться по сторонам и оценить обстановку");
    }
    if (!fallbacks.includes("Предпринять решительное действие")) {
      fallbacks.push("Предпринять решительное действие");
    }
    result.suggestedActions = fallbacks;
    result.suggested_actions = fallbacks;
  }

  if (!Array.isArray(result.skillChecks)) {
    result.skillChecks = [];
  }

  // Ensure any dialogue blocks have non-empty text
  const isEn = result.narrative ? isLikelyEnglishText(result.narrative) : false;

  // Extract quotes or lines from narrative
  const extractedQuotes: string[] = [];
  if (result.narrative && typeof result.narrative === "string") {
    // 1. Line dialogue starting with - or —
    const lineDialogueRegex = /(?:^|\n)\s*[-—]\s*([^\n]+)/g;
    let lineMatch;
    while ((lineMatch = lineDialogueRegex.exec(result.narrative)) !== null) {
      if (lineMatch[1].trim()) {
        extractedQuotes.push(lineMatch[1].trim());
      }
    }
    // 2. Quotes
    const quoteRegex = /["«“]([^"»”]+)["»”]/g;
    let quoteMatch;
    while ((quoteMatch = quoteRegex.exec(result.narrative)) !== null) {
      if (quoteMatch[1].trim()) {
        extractedQuotes.push(quoteMatch[1].trim());
      }
    }
  }

  let quoteIndex = 0;

  for (const block of result.narrativeBlocks) {
    if (block && typeof block === "object" && block.type === "dialogue") {
      const textVal = block.text ? String(block.text).trim() : "";
      
      // Check if text is actually empty, just punctuation, or placeholder
      const isEmpty = !textVal || textVal === "-" || textVal === "—" || textVal === "..." || textVal.replace(/[.\s\-\—\?\!]+/g, "") === "";
      
      if (isEmpty) {
        console.log(`[DIALOGUE REPAIR] Found empty dialogue block for speaker: "${block.speakerName || block.speakerId}"`);
        
        // Try Method A: Assign from extracted quotes
        if (quoteIndex < extractedQuotes.length) {
          block.text = extractedQuotes[quoteIndex];
          console.log(`[DIALOGUE REPAIR] Method A: Successfully restored dialogue from narrative quote: "${block.text}"`);
          quoteIndex++;
          continue;
        }

        // Try Method B: Use callToAction if it contains dialogue quotes
        if (result.callToAction && typeof result.callToAction === "string") {
          const ctaQuotes = [];
          const ctaQuoteRegex = /["«“]([^"»”]+)["»”]/g;
          let ctaMatch;
          while ((ctaMatch = ctaQuoteRegex.exec(result.callToAction)) !== null) {
            if (ctaMatch[1].trim()) {
              ctaQuotes.push(ctaMatch[1].trim());
            }
          }
          if (ctaQuotes.length > 0) {
            block.text = ctaQuotes[0];
            console.log(`[DIALOGUE REPAIR] Method B: Restored dialogue from callToAction quotes: "${block.text}"`);
            continue;
          }
        }

        // Method C: Advanced Context-Aware Fallback
        const sName = block.speakerName || (block.speakerId && gameState?.characters?.[block.speakerId]?.name) || "Неизвестный";
        const speakerLower = sName.toLowerCase();
        
        // Check player status
        let isPlayerGagged = false;
        let isPlayerBound = false;
        if (gameState?.player) {
          const statuses = gameState.player.statuses || [];
          isPlayerGagged = statuses.some((s: any) => {
            const n = String(s.name || s).toLowerCase();
            return n.includes("gag") || n.includes("кляп") || n.includes("немот") || n.includes("тишин");
          });
          isPlayerBound = statuses.some((s: any) => {
            const n = String(s.name || s).toLowerCase();
            return n.includes("bound") || n.includes("связан") || n.includes("плен") || n.includes("цеп");
          });
        }

        // Analyze last player action/input context
        const actText = action ? action.toLowerCase() : "";
        const isTryingToSpeak = actText.includes("мыч") || actText.includes("сказа") || actText.includes("говор") || actText.includes("крич") || actText.includes("шеп");

        if (isEn) {
          // English Fallbacks
          const isGuard = speakerLower.includes("guard") || speakerLower.includes("soldier") || speakerLower.includes("captor") || speakerLower.includes("jailer") || speakerLower.includes("bandit") || speakerLower.includes("enemy");
          
          if (isGuard) {
            if (isPlayerGagged) {
              block.text = isTryingToSpeak 
                ? "Quiet down, trash! No use trying to mumble through that gag." 
                : "Keep quiet! One more peep from you and you'll regret it.";
            } else if (isPlayerBound) {
              block.text = "Don't squirm. You aren't going anywhere anyway.";
            } else {
              block.text = "Watch your step, traveler. We are watching you.";
            }
          } else {
            // Friendly/Neutral
            if (isPlayerGagged) {
              block.text = "Oh dear, your mouth is bound! Hang on, I will try to help you...";
            } else if (isPlayerBound) {
              block.text = "Let's get you out of those bounds first. Hold still.";
            } else {
              block.text = `Hello there. I am ${sName}. Let us talk.`;
            }
          }
        } else {
          // Russian Fallbacks
          const isGuard = speakerLower.includes("страж") || speakerLower.includes("солдат") || speakerLower.includes("враг") || speakerLower.includes("похит") || speakerLower.includes("тюрем") || speakerLower.includes("разбой") || speakerLower.includes("плен");
          
          if (isGuard) {
            if (isPlayerGagged) {
              block.text = isTryingToSpeak 
                ? "Помалкивай, отребье! Бесполезно мычать через этот кляп." 
                : "Лежи смирно и молчи! Любой шорох — и тебе не поздоровится.";
            } else if (isPlayerBound) {
              block.text = "Даже не думай дергаться. Отсюда еще никто не сбегал.";
            } else {
              block.text = "Следи за своими манерами, путник. Городская стража не дремлет.";
            }
          } else {
            // Friendly/Neutral
            if (isPlayerGagged) {
              block.text = "О боги, у тебя кляп во рту! Потерпи секунду, я помогу снять его...";
            } else if (isPlayerBound) {
              block.text = "Надо поскорее развязать эти веревки. Не двигайся, сейчас помогу.";
            } else {
              block.text = `Приветствую. Меня зовут ${sName}. Нам есть что обсудить.`;
            }
          }
        }
        console.log(`[DIALOGUE REPAIR] Method C: Applied context-aware fallback dialogue: "${block.text}"`);
      }
    }
  }
}

function isLikelyEnglishText(text: string): boolean {
  if (!text) return false;
  const latinCount = (text.match(/[a-zA-Z]/g) || []).length;
  const cyrillicCount = (text.match(/[а-яА-ЯёЁ]/g) || []).length;
  if (latinCount > 5 && cyrillicCount < 3) {
    return true;
  }
  return false;
}

async function translateResultToRussianIfNeeded(result: any, ai: GoogleGenAI, preferredModel?: string) {
  if (!result || typeof result !== "object") return;

  const model = normalizeGeminiModel(preferredModel || "gemini-2.5-flash");

  const translateField = async (text: string): Promise<string> => {
    if (!text || typeof text !== "string") return text;
    if (isLikelyEnglishText(text)) {
      try {
        console.log(`[TRANSLATION] Translating English text to Russian: "${text.slice(0, 40)}..."`);
        const response = await ai.models.generateContent({
          model,
          contents: `Translate the following text from English to Russian. Preserve the original RPG/fantasy atmosphere, style, formatting (like Markdown bold/italics), and tone. Do not add any conversational commentary, preambles, or explanations. Translate strictly and return ONLY the translated Russian text:\n\n${text}`
        });
        return response.text?.trim() || text;
      } catch (err) {
        console.error("[TRANSLATION ERROR]:", err);
        return text;
      }
    }
    return text;
  };

  if (result.narrative) {
    result.narrative = await translateField(result.narrative);
  }

  if (result.callToAction) {
    result.callToAction = await translateField(result.callToAction);
  }

  if (Array.isArray(result.suggestedActions)) {
    for (let i = 0; i < result.suggestedActions.length; i++) {
      result.suggestedActions[i] = await translateField(result.suggestedActions[i]);
    }
  }

  if (Array.isArray(result.narrativeBlocks)) {
    for (const block of result.narrativeBlocks) {
      if (block && block.type !== "system" && block.text) {
        block.text = await translateField(block.text);
      }
    }
  }

  if (result.stateChanges && typeof result.stateChanges === "object") {
    const sc = result.stateChanges;

    if (Array.isArray(sc.discoveredLocations)) {
      for (const loc of sc.discoveredLocations) {
        if (loc && typeof loc === "object") {
          if (loc.name) loc.name = await translateField(loc.name);
          if (loc.description) loc.description = await translateField(loc.description);
          if (loc.weather) loc.weather = await translateField(loc.weather);
        }
      }
    }

    if (sc.proposedLocationTransition && typeof sc.proposedLocationTransition === "object") {
      const plt = sc.proposedLocationTransition;
      if (plt.targetLocationName) {
        plt.targetLocationName = await translateField(plt.targetLocationName);
      }
      if (plt.proposalText) {
        plt.proposalText = await translateField(plt.proposalText);
      }
    }

    if (sc.locationChanges && typeof sc.locationChanges === "object") {
      const lc = sc.locationChanges;
      if (lc.descriptionUpdate) {
        lc.descriptionUpdate = await translateField(lc.descriptionUpdate);
      }
      if (Array.isArray(lc.charactersAdded)) {
        for (const npc of lc.charactersAdded) {
          if (npc && typeof npc === "object") {
            if (npc.name) npc.name = await translateField(npc.name);
            if (npc.description) npc.description = await translateField(npc.description);
            if (npc.clothing) npc.clothing = await translateField(npc.clothing);
          }
        }
      }
    }
  }
}

app.post("/api/generate/enrich-entity", async (req, res) => {
  try {
    const { entityId, entityType, entityName, gameState, config } = req.body;
    console.log(`[ENRICH GEN] Request received. Enriching ${entityType} "${entityName}" (ID: ${entityId})`);

    if (!entityId || !entityType || !entityName || !gameState) {
      return res.status(400).json({ error: "Missing required fields: entityId, entityType, entityName, gameState" });
    }

    const isEn = config?.language === "en";
    const isRussian = !isEn;

    let selectedSchema: any;
    let selectedJsonSchema: any;

    if (entityType === "character") {
      selectedSchema = enrichCharacterGeminiSchema;
      selectedJsonSchema = enrichCharacterJsonSchema;
    } else if (entityType === "faction") {
      selectedSchema = enrichFactionGeminiSchema;
      selectedJsonSchema = enrichFactionJsonSchema;
    } else if (entityType === "location") {
      selectedSchema = enrichLocationGeminiSchema;
      selectedJsonSchema = enrichLocationJsonSchema;
    } else if (entityType === "lore") {
      selectedSchema = enrichLoreGeminiSchema;
      selectedJsonSchema = enrichLoreJsonSchema;
    } else {
      return res.status(400).json({ error: `Invalid entityType: ${entityType}` });
    }

    const { prompt } = buildEnrichPrompt({
      entityId,
      entityType,
      entityName,
      gameState,
      isRussian
    });

    const isCustomProvider = config?.provider === "custom";
    selectedSchema = localizeAndTranslateSchema(selectedSchema, isRussian, isCustomProvider);
    selectedJsonSchema = convertGenAiSchemaToJsonSchema(selectedSchema);

    let result: any;

    if (config?.provider === "custom") {
      if (!config.customEndpoint) {
        return res.status(400).json({ error: "Custom endpoint URL is required" });
      }
      result = await callCustomEndpoint(
        config.customEndpoint,
        config.customApiKey || "",
        config.model || "",
        prompt,
        selectedJsonSchema,
        req.signal
      );
    } else {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({ error: "GEMINI_API_KEY environment variable is missing" });
      }
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
      });
      const model = normalizeGeminiModel(config?.model || "gemini-2.5-flash");
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: selectedSchema,
          temperature: 0.7
        }
      });
      const text = response.text;
      if (!text) {
        throw new Error("Empty response from Gemini API");
      }
      result = strictJsonParse(text.trim());
      if (selectedSchema) {
        result = enforceStrictSchema(result, selectedSchema);
      }
    }

    if (result && typeof result === "object") {
      result = normalizeRussianJsonResult(result);
    }

    if (!isEn) {
      const translateAi = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY || "",
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
      });
      const model = normalizeGeminiModel(config?.model || "gemini-2.5-flash");
      const translateField = async (text: string): Promise<string> => {
        if (!text || typeof text !== "string") return text;
        if (isLikelyEnglishText(text)) {
          try {
            const response = await translateAi.models.generateContent({
              model,
              contents: `Translate the following text from English to Russian. Preserve the original RPG/fantasy atmosphere, style, formatting (like Markdown bold/italics), and tone. Do not add any conversational commentary, preambles, or explanations. Translate strictly and return ONLY the translated Russian text:\n\n${text}`
            });
            return response.text?.trim() || text;
          } catch (err) {
            console.error("[TRANSLATION ERROR]:", err);
            return text;
          }
        }
        return text;
      };

      if (entityType === "character") {
        if (result.description) result.description = await translateField(result.description);
        if (result.backstory) {
          if (result.backstory.chapter1_origins) result.backstory.chapter1_origins = await translateField(result.backstory.chapter1_origins);
          if (result.backstory.chapter2_turningPoint) result.backstory.chapter2_turningPoint = await translateField(result.backstory.chapter2_turningPoint);
          if (result.backstory.chapter3_currentMotives) result.backstory.chapter3_currentMotives = await translateField(result.backstory.chapter3_currentMotives);
        }
        if (result.personalityArchetype) result.personalityArchetype = await translateField(result.personalityArchetype);
        if (result.dialogueStyle) result.dialogueStyle = await translateField(result.dialogueStyle);
        if (result.secretGoals) result.secretGoals = await translateField(result.secretGoals);
        if (result.appearance) result.appearance = await translateField(result.appearance);
        if (result.clothing) result.clothing = await translateField(result.clothing);
      } else if (entityType === "faction") {
        if (result.description) result.description = await translateField(result.description);
        if (result.alignment) result.alignment = await translateField(result.alignment);
        if (result.influence) result.influence = await translateField(result.influence);
        if (Array.isArray(result.allies)) {
          for (let i = 0; i < result.allies.length; i++) {
            result.allies[i] = await translateField(result.allies[i]);
          }
        }
        if (Array.isArray(result.rivals)) {
          for (let i = 0; i < result.rivals.length; i++) {
            result.rivals[i] = await translateField(result.rivals[i]);
          }
        }
        if (Array.isArray(result.laws)) {
          for (let i = 0; i < result.laws.length; i++) {
            result.laws[i] = await translateField(result.laws[i]);
          }
        }
      } else if (entityType === "location") {
        if (result.description) result.description = await translateField(result.description);
        if (result.preHistory) result.preHistory = await translateField(result.preHistory);
        if (result.architecture) result.architecture = await translateField(result.architecture);
        if (result.designDetails) result.designDetails = await translateField(result.designDetails);
      }
    }

    res.json(result);
  } catch (error: any) {
    console.error("[ENRICH ERROR]:", error);
    res.status(500).json({ error: error?.message || "Failed to enrich entity" });
  }
});

async function startServer() {
  app.post("/api/edit-narrative", async (req, res) => {
    try {
      const { config, originalContent, userPrompt, isEnglish } = req.body;
      const modelIdentifier = config.model || "gemini-2.5-pro";
      
      const isRussian = !isEnglish;
      const prompt = buildNarrativeEditPrompt({ originalContent, userPrompt, isRussian });

      let editedText = "";
      
      if (config.endpointUrl && config.endpointUrl.trim().length > 0) {
        // Fallback to custom endpoint if provided
        const schema = {
           type: "object",
           properties: { editedContent: { type: "string" } },
           required: ["editedContent"]
        };
        const customRes = await callCustomEndpoint(config.endpointUrl, config.apiKey || "", config.model, prompt, schema);
        editedText = customRes.editedContent;
      } else {
        const ai = new GoogleGenAI({ apiKey: config.apiKey || process.env.GEMINI_API_KEY });
        const resp = await ai.models.generateContent({
          model: modelIdentifier,
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          config: {
            temperature: 0.7,
            responseMimeType: "application/json",
            responseSchema: {
               type: Type.OBJECT,
               properties: { editedContent: { type: Type.STRING } },
               required: ["editedContent"]
            }
          }
        });
        const parsed = strictJsonParse(resp.text || '{"editedContent": ""}');
        editedText = parsed.editedContent || "";
      }

      res.json({ editedContent: editedText });
    } catch (error: any) {
      console.error("[Edit Narrative] Error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
