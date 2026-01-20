import OpenAI from 'openai';
import dotenv from 'dotenv';

dotenv.config();

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// --- Types ---

export interface JsonSchemaProp {
  type?: string;
  enum?: unknown[];
  [key: string]: unknown;
}

export interface JsonSchemaDefinition {
  type?: string;
  required?: string[];
  properties?: Record<string, JsonSchemaProp>;
  [key: string]: unknown;
}

export type ConvertResult =
  | { success: true; json: unknown }
  | { success: false; error: string; json: null };

export type ValidateResult = { valid: true } | { valid: false; error: string };

export interface SchemaRow {
  id: string;
  name: string;
  description?: string | null;
  schema_definition: JsonSchemaDefinition | object;
  [key: string]: unknown;
}

export function errMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * Converts natural language or messy input to structured JSON
 * Handles both:
 * 1. Natural language → JSON
 * 2. Messy/non-standard input → Normalized JSON
 */
export async function convertToJSON(
  inputText: string,
  schemaDefinition: JsonSchemaDefinition | object,
  schemaName: string
): Promise<ConvertResult> {
  try {
    const now = new Date();
    const refDateTime = now.toISOString().slice(0, 19);

    const systemPrompt = `You are a JSON converter assistant. Your task is to convert user input (which can be natural language, messy JSON, semi-structured text, or any combination) into a clean, valid JSON object that strictly follows the provided JSON schema.

Rules:
1. Extract ALL relevant information from the input, even if it's messy or in different formats
2. Normalize field names to match the schema exactly
3. DATES AND TIMES: Convert to ISO8601 (YYYY-MM-DDTHH:mm:ss or YYYY-MM-DDTHH:mm:ssZ). For datetime/date/due_date/close_date fields, you MUST resolve relative expressions using the reference date provided: "tomorrow" → next calendar day, "at 3pm" / "3pm" → 15:00, "next week" → 7 days from reference, "in 2 hours" → reference + 2h, etc. NEVER leave a required datetime/date field as null when the input contains any date or time mention.
4. Convert numbers properly (handle "5k" → 5000, "1.5M" → 1500000, etc.)
5. Extract arrays from lists, bullet points, or comma-separated values
6. If a field is truly missing from input and is required by schema, use null only when there is no hint in the text
7. Return ONLY valid JSON, no markdown, no code blocks, no explanations
8. Handle typos and variations in field names intelligently (e.g., "budg" → "budget", "date" → "datetime")
9. If input contains JSON-like structures, normalize them to match the schema

Return ONLY the JSON object, nothing else.`;

    const userPrompt = `Schema name: ${schemaName}

Reference date/time for resolving relative dates (e.g. "tomorrow", "at 3pm", "next week"): ${refDateTime}

JSON Schema:
${JSON.stringify(schemaDefinition, null, 2)}

User Input:
${inputText}

Convert this input to a JSON object that matches the schema above. Resolve any relative dates/times using the reference. Return ONLY the JSON object.`;

    const completion = await openai.chat.completions.create({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.1, // Low temperature for consistent, structured output
      response_format: { type: 'json_object' }, // Force JSON output
    });

    const responseText = (completion.choices[0].message.content ?? '').trim();

    // Try to parse JSON (might be wrapped in markdown code blocks)
    let jsonString = responseText;

    // Remove markdown code blocks if present
    if (jsonString.startsWith('```')) {
      jsonString = jsonString.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
    }

    const parsedJSON: unknown = JSON.parse(jsonString);

    return { success: true, json: parsedJSON };
  } catch (error) {
    console.error('LLM conversion error:', error);

    return {
      success: false,
      error: errMessage(error),
      json: null,
    };
  }
}

/**
 * Agentic/tool-using: LLM selects the best schema for the input via OpenAI function calling.
 */
export async function selectSchema(
  inputText: string,
  schemas: SchemaRow[]
): Promise<SchemaRow | null> {
  if (!schemas?.length) return null;
  const schemaNames = schemas.map((s) => s.name);
  const schemaList = schemas.map((s) => `- ${s.name}: ${s.description}`).join('\n');
  try {
    const completion = await openai.chat.completions.create({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content:
            "You choose the best matching JSON schema for the user's input. Use the select_schema tool with the schema name.",
        },
        {
          role: 'user',
          content: `User input to convert to JSON:\n\n"${inputText}"\n\nAvailable schemas:\n${schemaList}\n\nWhich schema fits best?`,
        },
      ],
      tools: [
        {
          type: 'function',
          function: {
            name: 'select_schema',
            description:
              'Select the schema that best fits the user input for converting to structured JSON',
            parameters: {
              type: 'object',
              properties: { schema_name: { type: 'string', enum: schemaNames } },
              required: ['schema_name'],
            },
          },
        },
      ],
      tool_choice: { type: 'function', function: { name: 'select_schema' } },
    });
    const msg = completion.choices[0]?.message;
    const tc = msg?.tool_calls?.[0];
    if (!tc || tc.function?.name !== 'select_schema') return null;
    let args: { schema_name?: string };
    try {
      args = JSON.parse(tc.function.arguments || '{}') as { schema_name?: string };
    } catch {
      return null;
    }
    const chosen = schemas.find((s) => s.name === args?.schema_name);
    return chosen ?? schemas[0];
  } catch (err) {
    console.error('Schema selection error:', err);
    return null;
  }
}

/**
 * Validates JSON against schema (basic validation)
 * For production, you'd want to use a proper JSON Schema validator like ajv
 */
export function validateJSON(
  json: Record<string, unknown>,
  schemaDefinition: JsonSchemaDefinition | object
): ValidateResult {
  try {
    const schema = schemaDefinition as JsonSchemaDefinition;
    // Basic validation - check required fields
    if (schema.required) {
      for (const field of schema.required) {
        if (json[field] === undefined || json[field] === null) {
          return {
            valid: false,
            error: `Missing required field: ${field}`,
          };
        }
      }
    }

    // Check enum values (skip when value is null/undefined — optional field left empty)
    if (schema.properties) {
      for (const [field, fieldSchema] of Object.entries(schema.properties)) {
        if (json[field] != null && fieldSchema?.enum) {
          if (!fieldSchema.enum.includes(json[field])) {
            return {
              valid: false,
              error: `Field "${field}" has invalid value. Must be one of: ${fieldSchema.enum.join(', ')}`,
            };
          }
        }
      }
    }

    return { valid: true };
  } catch (error) {
    return {
      valid: false,
      error: errMessage(error),
    };
  }
}
