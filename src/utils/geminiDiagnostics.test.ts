import { describe, it, expect } from "vitest";
import { 
  analyzeSchemaComplexity, 
  parseGeminiError, 
  logGeminiDiagnosticError 
} from "./geminiDiagnostics";
import { Type } from "@google/genai";

describe("geminiDiagnostics", () => {
  describe("analyzeSchemaComplexity", () => {
    it("should accurately count nodes and depth for a simple schema", () => {
      const schema = {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          count: { type: Type.INTEGER }
        },
        required: ["title"]
      };

      const report = analyzeSchemaComplexity(schema);
      expect(report.totalNodes).toBe(3); // root + 2 properties
      expect(report.maxDepth).toBe(2);
      expect(report.topLevelPropertiesCount).toBe(2);
      expect(report.topLevelProperties).toContain("title");
      expect(report.topLevelProperties).toContain("count");
      expect(report.requiredFields).toContain("title");
      expect(report.warnings.length).toBe(0);
    });

    it("should detect non-ASCII property keys and generate warnings", () => {
      const schema = {
        type: Type.OBJECT,
        properties: {
          "название": { type: Type.STRING }
        }
      };

      const report = analyzeSchemaComplexity(schema);
      expect(report.warnings.length).toBeGreaterThan(0);
      expect(report.warnings[0]).toContain("не-ASCII");
    });

    it("should detect excessive complexity if node count exceeds limit", () => {
      const nestedProps: any = {};
      for (let i = 0; i < 230; i++) {
        nestedProps[`field_${i}`] = { type: Type.STRING };
      }
      const largeSchema = {
        type: Type.OBJECT,
        properties: nestedProps
      };

      const report = analyzeSchemaComplexity(largeSchema);
      expect(report.totalNodes).toBeGreaterThan(220);
      expect(report.warnings.some(w => w.includes("Слишком высокая сложность"))).toBe(true);
    });
  });

  describe("parseGeminiError", () => {
    it("should unwrap nested JSON error strings from Google Gemini SDK", () => {
      const rawSdkErr = {
        message: JSON.stringify({
          error: {
            code: 400,
            message: "Request contains an invalid argument.",
            status: "INVALID_ARGUMENT"
          }
        }),
        code: 400,
        status: "Bad Request"
      };

      const parsed = parseGeminiError(rawSdkErr);
      expect(parsed.statusCode).toBe(400);
      expect(parsed.statusText).toBe("INVALID_ARGUMENT");
      expect(parsed.cleanMessage).toBe("Request contains an invalid argument.");
      expect(parsed.isInvalidArgument).toBe(true);
      expect(parsed.isQuotaOrRateLimit).toBe(false);
    });

    it("should unwrap double-nested JSON error strings", () => {
      const doubleNested = {
        message: JSON.stringify({
          error: {
            message: JSON.stringify({
              error: {
                code: 400,
                message: "Schema validation failed for model response.",
                status: "INVALID_ARGUMENT"
              }
            })
          }
        })
      };

      const parsed = parseGeminiError(doubleNested);
      expect(parsed.statusCode).toBe(400);
      expect(parsed.statusText).toBe("INVALID_ARGUMENT");
      expect(parsed.cleanMessage).toBe("Schema validation failed for model response.");
      expect(parsed.isInvalidArgument).toBe(true);
    });

    it("should correctly identify quota / resource_exhausted errors", () => {
      const quotaErr = new Error("Resource has been exhausted (e.g. check quota). code: 429");
      const parsed = parseGeminiError(quotaErr);
      expect(parsed.isQuotaOrRateLimit).toBe(true);
      expect(parsed.isInvalidArgument).toBe(false);
    });

    it("should correctly identify empty response errors", () => {
      const emptyErr = new Error("Empty response returned from model gemini-2.5-flash");
      const parsed = parseGeminiError(emptyErr);
      expect(parsed.isEmptyResponse).toBe(true);
    });
  });

  describe("logGeminiDiagnosticError", () => {
    it("should execute cleanly and return parsed error structure without throwing", () => {
      const err = new Error("Request contains an invalid argument.");
      const schema = {
        type: Type.OBJECT,
        properties: {
          test: { type: Type.STRING }
        }
      };

      const result = logGeminiDiagnosticError(
        "TEST CONTEXT",
        "gemini-3.8-flash",
        1,
        2,
        err,
        {
          prompt: "Hello world prompt",
          systemInstruction: "You are an assistant",
          responseSchema: schema
        }
      );

      expect(result).toBeDefined();
      expect(result.isInvalidArgument).toBe(true);
    });
  });
});
