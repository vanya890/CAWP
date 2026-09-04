/**
 * Модуль диагностики, анализа схем и детального логирования ошибок Google Gemini API.
 * Разработан для выявления причин ошибок INVALID_ARGUMENT (400), RESOURCE_EXHAUSTED (429),
 * сбоев парсинга и пустых ответов моделей.
 */

export interface SchemaComplexityReport {
  totalNodes: number;
  maxDepth: number;
  topLevelPropertiesCount: number;
  topLevelProperties: string[];
  requiredFields: string[];
  approximateSizeBytes: number;
  warnings: string[];
}

export interface ParsedGeminiError {
  statusCode: number | null;
  statusText: string | null;
  cleanMessage: string;
  isInvalidArgument: boolean;
  isQuotaOrRateLimit: boolean;
  isEmptyResponse: boolean;
  isModelNotFound: boolean;
  isTransientNetworkOrServer: boolean;
  rawDetails: any;
}

/**
 * Рекурсивно анализирует сложность и структуру JSON-схемы (responseSchema).
 * Gemini API накладывает внутренние ограничения на количество узлов, глубину вложенности
 * и специфические типы данных в OpenAPI schema.
 */
export function analyzeSchemaComplexity(schema: any, currentDepth = 1): SchemaComplexityReport {
  const report: SchemaComplexityReport = {
    totalNodes: 1,
    maxDepth: currentDepth,
    topLevelPropertiesCount: 0,
    topLevelProperties: [],
    requiredFields: [],
    approximateSizeBytes: 0,
    warnings: []
  };

  if (!schema || typeof schema !== "object") {
    return report;
  }

  try {
    report.approximateSizeBytes = JSON.stringify(schema).length;
  } catch {
    report.approximateSizeBytes = 0;
  }

  if (schema.required && Array.isArray(schema.required)) {
    report.requiredFields = [...schema.required];
  }

  if (schema.properties && typeof schema.properties === "object") {
    const propKeys = Object.keys(schema.properties);
    report.topLevelPropertiesCount = propKeys.length;
    report.topLevelProperties = propKeys;

    for (const key of propKeys) {
      // Проверка на не-ASCII символы в ключах (Gemini требует латинские идентификаторы свойств)
      if (/[^\x00-\x7F]/.test(key)) {
        report.warnings.push(`Ключ свойства "${key}" содержит не-ASCII символы. Gemini API требует латинские ключи в responseSchema.`);
      }

      const childReport = analyzeSchemaComplexity(schema.properties[key], currentDepth + 1);
      report.totalNodes += childReport.totalNodes;
      if (childReport.maxDepth > report.maxDepth) {
        report.maxDepth = childReport.maxDepth;
      }
      if (childReport.warnings.length > 0) {
        report.warnings.push(...childReport.warnings);
      }
    }
  }

  if (schema.items && typeof schema.items === "object") {
    const childReport = analyzeSchemaComplexity(schema.items, currentDepth + 1);
    report.totalNodes += childReport.totalNodes;
    if (childReport.maxDepth > report.maxDepth) {
      report.maxDepth = childReport.maxDepth;
    }
    if (childReport.warnings.length > 0) {
      report.warnings.push(...childReport.warnings);
    }
  }

  if (currentDepth === 1) {
    // Проверка глобальных порогов сложности схемы
    if (report.totalNodes > 220) {
      report.warnings.push(
        `Слишком высокая сложность схемы: обнаружено ${report.totalNodes} узлов (рекомендуется <= 150). Это частая причина ошибки 400 INVALID_ARGUMENT.`
      );
    }
    if (report.maxDepth > 7) {
      report.warnings.push(
        `Слишком глубокая вложенность схемы: уровень ${report.maxDepth} (рекомендуется <= 5-6).`
      );
    }
  }

  return report;
}

/**
 * Извлекает чистую структуру ошибки из сложного ответа Gemini SDK,
 * включая рекурсивный парсинг встроенных JSON-строк в поле message.
 */
export function parseGeminiError(err: any): ParsedGeminiError {
  let statusCode: number | null = null;
  let statusText: string | null = null;
  let cleanMessage = String(err?.message || err || "Неизвестная ошибка");
  let rawDetails: any = null;

  // Если ошибка уже содержит числовой код
  if (typeof err?.status === "number") statusCode = err.status;
  if (typeof err?.code === "number") statusCode = err.code;
  if (typeof err?.statusCode === "number") statusCode = err.statusCode;

  // Попытка распаковать вложенный JSON в message
  if (typeof err?.message === "string") {
    const rawMsg = err.message.trim();
    if (rawMsg.startsWith("{") && rawMsg.endsWith("}")) {
      try {
        const parsed = JSON.parse(rawMsg);
        if (parsed.error) {
          rawDetails = parsed.error;
          if (parsed.error.code && typeof parsed.error.code === "number") {
            statusCode = parsed.error.code;
          }
          if (parsed.error.status && typeof parsed.error.status === "string") {
            statusText = parsed.error.status;
          }
          if (typeof parsed.error.message === "string") {
            // Иногда message внутри error также является строковым JSON
            const innerMsg = parsed.error.message.trim();
            if (innerMsg.startsWith("{") && innerMsg.endsWith("}")) {
              try {
                const innerParsed = JSON.parse(innerMsg);
                if (innerParsed.error) {
                  if (innerParsed.error.code) statusCode = innerParsed.error.code;
                  if (innerParsed.error.status) statusText = innerParsed.error.status;
                  cleanMessage = innerParsed.error.message || cleanMessage;
                }
              } catch {
                cleanMessage = innerMsg;
              }
            } else {
              cleanMessage = innerMsg;
            }
          }
        }
      } catch {
        // Оставляем исходный message
      }
    }
  }

  const lowerMsg = cleanMessage.toLowerCase();
  const lowerStatus = String(statusText || "").toLowerCase();

  const isInvalidArgument = 
    statusCode === 400 || 
    lowerMsg.includes("invalid argument") || 
    lowerMsg.includes("invalid_argument") || 
    lowerStatus.includes("invalid_argument");

  const isQuotaOrRateLimit = 
    statusCode === 429 || 
    lowerMsg.includes("quota") || 
    lowerMsg.includes("rate limit") || 
    lowerMsg.includes("resource_exhausted") || 
    lowerStatus.includes("resource_exhausted");

  const isEmptyResponse = 
    lowerMsg.includes("empty response") || 
    lowerMsg.includes("no text returned");

  const isModelNotFound = 
    statusCode === 404 || 
    lowerMsg.includes("not found") || 
    lowerMsg.includes("unsupported model");

  const isTransientNetworkOrServer = 
    statusCode === 503 || 
    statusCode === 500 || 
    lowerMsg.includes("fetch failed") || 
    lowerMsg.includes("network") || 
    lowerMsg.includes("econnreset") || 
    lowerMsg.includes("etimedout") || 
    lowerMsg.includes("high demand") || 
    lowerMsg.includes("overloaded");

  return {
    statusCode,
    statusText,
    cleanMessage,
    isInvalidArgument,
    isQuotaOrRateLimit,
    isEmptyResponse,
    isModelNotFound,
    isTransientNetworkOrServer,
    rawDetails
  };
}

/**
 * Выводит детальный и структурированный диагностический отчет в консоль сервера.
 * Отчет наглядно объясняет причину сбоя, характеристики запроса и схему ответа.
 */
export function logGeminiDiagnosticError(
  contextTag: string,
  model: string,
  attempt: number,
  maxAttempts: number,
  rawError: any,
  meta?: {
    prompt?: string;
    systemInstruction?: string;
    responseSchema?: any;
  }
): ParsedGeminiError {
  const parsed = parseGeminiError(rawError);

  console.error("\n" + "=".repeat(75));
  console.error(`🚨 [${contextTag}] ОШИБКА ВЫЗОВА GEMINI API: модель "${model}" (попытка ${attempt}/${maxAttempts})`);
  console.error("-".repeat(75));
  console.error(`• HTTP Статус:   ${parsed.statusCode || "Не указан"} (${parsed.statusText || "N/A"})`);
  console.error(`• Текст ошибки:  ${parsed.cleanMessage}`);

  if (meta) {
    if (meta.prompt) {
      console.error(`• Длина промпта: ${meta.prompt.length} символов`);
    }
    if (meta.systemInstruction) {
      console.error(`• Системная инструкция: ${meta.systemInstruction.length} символов`);
    }

    if (meta.responseSchema) {
      const schemaReport = analyzeSchemaComplexity(meta.responseSchema);
      console.error(`• Анализ responseSchema:`);
      console.error(`    - Всего узлов: ${schemaReport.totalNodes}`);
      console.error(`    - Макс. глубина вложенности: ${schemaReport.maxDepth}`);
      console.error(`    - Свойств верхнего уровня: ${schemaReport.topLevelPropertiesCount} [${schemaReport.topLevelProperties.join(", ")}]`);
      console.error(`    - Размер JSON схемы: ~${Math.round(schemaReport.approximateSizeBytes / 1024 * 10) / 10} КБ`);
      
      if (schemaReport.warnings.length > 0) {
        console.error(`    - ⚠️ ПРЕДУПРЕЖДЕНИЯ СХЕМЫ:`);
        for (const w of schemaReport.warnings) {
          console.error(`        * ${w}`);
        }
      }
    }
  }

  // Детальные рекомендации по типу ошибки
  console.error("-".repeat(75));
  if (parsed.isInvalidArgument) {
    console.error(`🔍 [ДИАГНОСТИКА INVALID_ARGUMENT (400)]:`);
    console.error(`   Причина: Google Gemini API отклонил параметры запроса.`);
    console.error(`   Наиболее частые причины:`);
    console.error(`   1. Превышение лимита сложности схемы responseSchema (слишком много вложенных полей, объектов или массивов).`);
    console.error(`   2. Использование недопустимых типов данных OpenAPI (например, union-типы, anyOf, $ref, null-типы).`);
    console.error(`   3. Наличие нелатинских символов в именах свойств responseSchema.`);
    console.error(`   4. Пустые или некорректные значения в обязательных полях config.`);
    console.error(`   Действие: автоматический переход к следующей модели в цепочке fallback.`);
  } else if (parsed.isQuotaOrRateLimit) {
    console.error(`🔍 [ДИАГНОСТИКА RESOURCE_EXHAUSTED (429)]:`);
    console.error(`   Причина: Исчерпана квота запросов (RPM/TPD) для текущего проекта или модели "${model}".`);
    console.error(`   Действие: Немедленный переход на резервную модель.`);
  } else if (parsed.isEmptyResponse) {
    console.error(`🔍 [ДИАГНОСТИКА EMPTY_RESPONSE]:`);
    console.error(`   Причина: Модель вернула пустой ответ. В моделях с 'thinking' (мышлением) все токены могли уйти в размышления,`);
    console.error(`   либо сработал защитный фильтр безопасности.`);
    console.error(`   Решение: Для моделей 2.5 рекомендуется отключать бюджет размышлений ({ thinkingBudget: 0 }).`);
  } else if (parsed.isTransientNetworkOrServer) {
    console.error(`🔍 [ДИАГНОСТИКА СЕТЕВОГО СБОЯ / 503]:`);
    console.error(`   Причина: Временная недоступность шлюза или высокая нагрузка на серверы Google.`);
    console.error(`   Действие: Повторная попытка (retry) с задержкой.`);
  } else {
    console.error(`🔍 [НЕКЛАССИФИЦИРОВАННАЯ ОШИБКА]:`);
    console.error(`   Проверьте валидность API ключа GEMINI_API_KEY и сетевой доступ.`);
  }
  console.error("=".repeat(75) + "\n");

  return parsed;
}
