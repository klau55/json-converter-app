import express, { type Request, type Response } from 'express';
import pool from '../database/connection.ts';
import {
  convertToJSON,
  validateJSON,
  selectSchema,
  errMessage,
  type SchemaRow,
} from '../services/llmService.ts';

const router = express.Router();

// GET conversions (history), paginated: ?page=1&limit=10
router.get('/', async (req: Request, res: Response) => {
  try {
    const page = Math.max(1, parseInt(String(req.query.page), 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit), 10) || 10));

    const countResult = await pool.query('SELECT COUNT(*) FROM conversions');
    const total = parseInt(String(countResult.rows[0].count), 10);

    const result = await pool.query(
      `SELECT c.*, s.name as schema_name 
       FROM conversions c 
       LEFT JOIN schemas s ON c.schema_id = s.id 
       ORDER BY c.created_at DESC 
       LIMIT $1 OFFSET $2`,
      [limit, (page - 1) * limit]
    );

    res.json({
      conversions: result.rows,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    });
  } catch (error) {
    console.error('Error fetching conversions:', error);
    res.status(500).json({ error: 'Failed to fetch conversions' });
  }
});

// GET single conversion by ID
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const result = await pool.query(
      `SELECT c.*, s.name as schema_name, s.schema_definition 
       FROM conversions c 
       LEFT JOIN schemas s ON c.schema_id = s.id 
       WHERE c.id = $1`,
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Conversion not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error fetching conversion:', error);
    res.status(500).json({ error: 'Failed to fetch conversion' });
  }
});

interface PostConversionBody {
  inputText?: unknown;
  schemaId?: string;
}

// POST new conversion (schemaId optional: if missing, LLM auto-selects schema via tool calling)
router.post('/', async (req: Request, res: Response) => {
  const body = req.body as PostConversionBody;
  const inputText = (typeof body.inputText === 'string' ? body.inputText : '').trim();
  const schemaId = body.schemaId;

  if (!inputText) {
    return res.status(400).json({ error: 'inputText is required' });
  }

  let schema: SchemaRow;
  let schemaAutoDetected = false;

  try {
    if (schemaId) {
      const schemaResult = await pool.query('SELECT * FROM schemas WHERE id = $1', [schemaId]);
      if (schemaResult.rows.length === 0) {
        return res.status(404).json({ error: 'Schema not found' });
      }
      schema = schemaResult.rows[0] as SchemaRow;
    } else {
      const allResult = await pool.query('SELECT * FROM schemas ORDER BY name');
      const schemas = allResult.rows as SchemaRow[];
      if (schemas.length === 0) {
        return res.status(400).json({ error: 'No schemas defined' });
      }
      const selected = await selectSchema(inputText, schemas);
      if (!selected) {
        return res
          .status(400)
          .json({ error: 'Could not auto-detect schema. Please select one manually.' });
      }
      schema = selected;
      schemaAutoDetected = true;
    }

    // Convert using LLM
    const conversionResult = await convertToJSON(
      inputText,
      schema.schema_definition,
      schema.name
    );

    let validationStatus: 'ok' | 'schema_mismatch' | 'llm_error' = 'ok';
    let errorMessage: string | null = null;
    let outputJSON: unknown = null;

    if (conversionResult.success) {
      outputJSON = conversionResult.json;

      // Validate against schema (expects object; LLM with json_object returns object)
      const toValidate =
        outputJSON !== null && typeof outputJSON === 'object' && !Array.isArray(outputJSON)
          ? (outputJSON as Record<string, unknown>)
          : {};
      const validation = validateJSON(toValidate, schema.schema_definition);
      if (!validation.valid) {
        validationStatus = 'schema_mismatch';
        errorMessage = validation.error;
      }
    } else {
      validationStatus = 'llm_error';
      errorMessage = conversionResult.error;
    }

    // Save to database
    const insertResult = await pool.query(
      `INSERT INTO conversions (schema_id, input_text, output_json, validation_status, error_message)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [schema.id, inputText, outputJSON ? JSON.stringify(outputJSON) : null, validationStatus, errorMessage]
    );

    const savedConversion = insertResult.rows[0];

    res.status(201).json({
      ...savedConversion,
      output_json: outputJSON,
      schema_name: schema.name,
      schema_auto_detected: schemaAutoDetected,
    });
  } catch (error) {
    console.error('Error creating conversion:', error);
    res.status(500).json({
      error: 'Failed to create conversion',
      details: errMessage(error),
    });
  }
});

export default router;
