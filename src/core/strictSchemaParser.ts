import { logger } from "../utils/logger";

/**
 * Strict JSON Schema Parser and Anti-Injection Validator.
 * 
 * Guarantees that all AI outputs are processed strictly according to defined JSON Schemas:
 * 1. Parses raw JSON safely without loose fallbacks or degradation to unstructured text.
 * 2. Neutralizes JSON injections: strings containing nested JSON syntax remain strict string literals.
 * 3. Recursively enforces types according to schema definitions (string, number, integer, boolean, array, object).
 * 4. Filters out rogue, hallucinated, or injected keys not specified in schema properties.
 * 5. Prevents prototype pollution (__proto__, constructor, prototype).
 */

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/**
 * Safely parses raw JSON output from an AI model constrained by a JSON Schema.
 * Normalizes minor token boundary anomalies (such as codeblock fences or unescaped control characters)
 * without resorting to loose regex guessing or raw-text fallbacks.
 */
export function strictJsonParse(rawText: string): any {
  if (typeof rawText !== "string" || rawText.trim().length === 0) {
    throw new Error("[STRICT SCHEMA PARSER] Received empty or invalid response string from AI model.");
  }

  let text = rawText.trim();

  // Strip standard markdown wrappers if outputted by a proxy or engine
  if (text.startsWith("```")) {
    text = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  }

  try {
    return JSON.parse(text);
  } catch (initialErr: any) {
    // Attempt standard sanitization for unescaped control characters inside string literals
    try {
      const sanitized = sanitizeJsonStringLiterals(text);
      return JSON.parse(sanitized);
    } catch {
      // If still invalid, throw strict error - no loose guessing
      throw new Error(`[STRICT SCHEMA PARSER] Response does not adhere to strict JSON syntax: ${initialErr.message}. Output preview: ${text.slice(0, 250)}`);
    }
  }
}

/**
 * Cleans unescaped newlines/tabs inside double-quoted string literals in JSON.
 */
function sanitizeJsonStringLiterals(jsonStr: string): string {
  let result = "";
  let inString = false;
  let isEscaped = false;

  for (let i = 0; i < jsonStr.length; i++) {
    const char = jsonStr[i];

    if (inString) {
      if (isEscaped) {
        result += char;
        isEscaped = false;
      } else if (char === "\\") {
        result += char;
        isEscaped = true;
      } else if (char === '"') {
        result += char;
        inString = false;
      } else if (char === "\n") {
        result += "\\n";
      } else if (char === "\r") {
        result += "\\r";
      } else if (char === "\t") {
        result += "\\t";
      } else {
        result += char;
      }
    } else {
      if (char === '"') {
        inString = true;
      }
      result += char;
    }
  }

  return result;
}

/**
 * Recursively enforces JSON Schema constraints, validates types,
 * strips unknown / injected keys, and protects against prototype pollution.
 */
export function enforceStrictSchema(data: any, schema: any, path: string = "$"): any {
  if (data === null || data === undefined) {
    return data;
  }

  if (!schema || typeof schema !== "object") {
    return data;
  }

  const expectedType = String(schema.type || "").toLowerCase();

  // 1. STRING TYPE
  if (expectedType === "string") {
    if (typeof data === "string") {
      return data;
    }
    if (typeof data === "number" || typeof data === "boolean") {
      return String(data);
    }
    // If an object or array was unexpectedly supplied in a string field (possible injection),
    // convert it safely to a string literal and do not allow it to expand into structural fields.
    return JSON.stringify(data);
  }

  // 2. NUMBER / INTEGER TYPE
  if (expectedType === "number" || expectedType === "integer") {
    if (typeof data === "number" && !isNaN(data) && isFinite(data)) {
      return expectedType === "integer" ? Math.round(data) : data;
    }
    if (typeof data === "string") {
      const parsed = Number(data);
      if (!isNaN(parsed) && isFinite(parsed)) {
        return expectedType === "integer" ? Math.round(parsed) : parsed;
      }
    }
    logger.warn(`[STRICT SCHEMA PARSER] Expected number at ${path}, received:`, data);
    return 0;
  }

  // 3. BOOLEAN TYPE
  if (expectedType === "boolean") {
    return Boolean(data);
  }

  // 4. ARRAY TYPE
  if (expectedType === "array") {
    if (!Array.isArray(data)) {
      logger.warn(`[STRICT SCHEMA PARSER] Expected array at ${path}, received: ${typeof data}`);
      return [];
    }

    const itemSchema = schema.items;
    return data
      .filter(item => item !== null && item !== undefined)
      .map((item, idx) => enforceStrictSchema(item, itemSchema, `${path}[${idx}]`));
  }

  // 5. OBJECT TYPE
  if (expectedType === "object" || (schema.properties && typeof schema.properties === "object")) {
    if (typeof data !== "object" || data === null || Array.isArray(data)) {
      logger.warn(`[STRICT SCHEMA PARSER] Expected object at ${path}, received: ${typeof data}`);
      return {};
    }

    const sanitizedObj: Record<string, any> = {};
    const schemaProps = schema.properties || {};

    // Process declared schema properties
    for (const [propKey, propSchema] of Object.entries(schemaProps)) {
      if (FORBIDDEN_KEYS.has(propKey)) continue;

      if (Object.prototype.hasOwnProperty.call(data, propKey)) {
        const rawVal = data[propKey];
        sanitizedObj[propKey] = enforceStrictSchema(rawVal, propSchema, `${path}.${propKey}`);
      }
    }

    return sanitizedObj;
  }

  return data;
}

/**
 * High-level helper: Parses raw AI text and enforces the target schema.
 */
export function parseAndEnforceSchema(rawText: string, schema?: any): any {
  const parsed = strictJsonParse(rawText);
  if (!schema) return parsed;
  return enforceStrictSchema(parsed, schema);
}
