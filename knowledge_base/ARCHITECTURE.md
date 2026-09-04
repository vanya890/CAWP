# Архитектура RPG Studio

## 1. Обзор Системы

RPG Studio представляет собой модульную полнофункциональную платформу (Full-Stack Express + React 18 + Vite + TypeScript) для интерактивных ролевых игр с поддержкой как облачных (Google Gemini), так и локальных нейросетевых движков (Ollama, LM Studio, vLLM, OpenAI-compatible).

```
┌───────────────────────────────────────────────────────────┐
│                      React Client                         │
│  - gameStore.ts (Zustand State Engine)                    │
│  - GameUI, WorldCreation, CharacterView, LocationView     │
│  - statusEffects, dnd mechanics, inventory system         │
└─────────────────────────────┬─────────────────────────────┘
                              │ HTTP / SSE Stream
┌─────────────────────────────▼─────────────────────────────┐
│                   Express Backend Server                  │
│  - /api/generate/world (Streaming & Strict Schema)        │
│  - /api/generate/action (D20 Evaluator & GM Response)     │
│  - /api/generate/enrich-entity (Entity Deepener)          │
│  - /api/edit-narrative (Text Rewriter)                    │
└─────────────────────────────┬─────────────────────────────┘
                              │
          ┌───────────────────┴───────────────────┐
          ▼                                       ▼
┌──────────────────┐                    ┌──────────────────┐
│  Google Gemini   │                    │ Local / Custom   │
│  SDK (GenAI)     │                    │ OpenAI Endpoint  │
└──────────────────┘                    └──────────────────┘
```

---

## 2. Модульная структура ядра (`src/core/`)

- **`strictSchemaParser.ts`**: Бескомпромиссный парсер JSON-ответов с рекурсивной нормализацией типов, очисткой от несанкционированных полей и защитой от инъекций.
- **`validator.ts`**: Валидация типов данных и ограничений длины реляционной базы данных.
- **`sanitizer.ts`**: Санитизация и дедупликация сущностей (NPC, локаций, предметов).
- **`promptBuilders.ts`**: Чистые контекстные промпты без упоминаний JSON (форматирование делегировано JSON-схемам).
- **`statusEffects.ts`**: Механика состояний персонажа (связан, кляп во рту, отравление, ранения).
- **`dnd.ts`**: Броски D20, расчет модификаторов характеристик и исходов проверок навыков.

---

## 3. Поток обработки действия игрока

1. **Игрок отправляет действие** → UI вызывает `submitAction` в `gameStore`.
2. **Проверка ограничений персонажа** (`checkCharacterRestrictions`): блокировка действий при физической невозможности (кляп, паралич, нокаут).
3. **Бросок D20 (при необходимости)** (`evaluateActionDiceRoll`): детерминированный бросок на клиенте/сервере.
4. **Формирование промпта и схемы** (`buildActionUserPrompt`, `actionResGeminiSchema`).
5. **Запрос к ИИ с жесткой схемой**:
   - Gemini: `responseSchema: targetActionSchema`
   - Custom: `response_format: { type: "json_schema", json_schema: { strict: true, schema: targetActionJsonSchema } }`
6. **Строгий парсинг** (`strictJsonParse` + `enforceStrictSchema`).
7. **Санитизация и дедупликация** (`findMatchingExistingCharacter`): предотвращение дублирования NPC.
8. **Обновление состояния игры**: синхронизация инвентаря, характеристик, перемещений и логов в `gameStore`.
