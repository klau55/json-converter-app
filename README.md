# JSON Converter

Converts natural language into structured JSON using OpenAI and 4 predefined schemas (meeting, task, contact, deal). Select a schema to see a hint for using it.
Option **Auto-detect** picks the schema via OpenAI tool calling.

**Solo project.** PERN: PostgreSQL, Express, React, Node. TypeScript on client and server.

---

## Run

**Prereqs:** Node 18+, PostgreSQL, OpenAI API key.

```bash
npm run install-all
createdb json_converter
psql json_converter -f server/database/schema.sql
```

Copy `server/.env.example` → `server/.env`, set `DB_*`, `OPENAI_API_KEY`.

```bash
npm run dev   # server :5000, client :3000
```

---

## Structure

```
server/     Express + TS. database/, routes/, services/llmService.ts
client/     Vite + React + TS. components: ConverterForm, ConversionHistory
```

- **Schemas** in DB; **LLM** does extraction + normalization (dates, numbers, enums).
- **Auto-detect:** one tool-call to `select_schema`, then convert.
- **Validation:** required fields + enum; `null` for optional fields is allowed.
- **History:** paginated (10 per page); Prev/Next in the UI.

---

## API

| Method | Path                 | Notes                                                                           |
| ------ | -------------------- | ------------------------------------------------------------------------------- |
| GET    | /api/schemas         | List schemas                                                                    |
| GET    | /api/schemas/:id     | One schema                                                                      |
| GET    | /api/conversions     | `?page=1&limit=10`. Response: `{ conversions, total, page, limit, totalPages }` |
| GET    | /api/conversions/:id | One conversion                                                                  |
| POST   | /api/conversions     | Body: `{ inputText, schemaId? }`. Omit `schemaId` → auto-detect                 |
| GET    | /api/health          | `{ status }` — for health checks                                                |

---

## Trade-offs

- Very basic JSON validation (no ajv). 4 predefined schemas only. One LLM call per convert + one for auto-detect.
- No auth.
- OpenAI only; no fallback to other LLM providers.
- No caching: same input always calls the API.
- No prompt-injection checks: user input is sent as-is to the LLM; crafted text can steer the model.
- Tested only on PC and Opera browser, for phones didnt adapt UI.

---

## Deploy

Deployed on **Fly.io**: app and Fly Postgres in one org. API and SPA served from one app. See `fly.toml`, `Dockerfile`.

---

Live: https://json-converter-app.fly.dev
