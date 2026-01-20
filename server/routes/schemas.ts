import express, { type Request, type Response } from 'express';
import pool from '../database/connection.ts';

const router = express.Router();

interface SchemaDbRow {
  example_inputs?: unknown;
  example_input?: string | null;
  [key: string]: unknown;
}

function normalizeExampleInputs(r: SchemaDbRow): string[] {
  return (r.example_inputs && Array.isArray(r.example_inputs) && r.example_inputs.length > 0)
    ? (r.example_inputs as string[])
    : (r.example_input ? [r.example_input] : []);
}

// GET all schemas (supports old DB without example_inputs)
router.get('/', async (_req: Request, res: Response) => {
  try {
    let result;
    try {
      result = await pool.query(
        'SELECT id, name, description, schema_definition, example_input, example_inputs FROM schemas ORDER BY name'
      );
    } catch (e: unknown) {
      if ((e as { code?: string })?.code === '42703') {
        result = await pool.query(
          'SELECT id, name, description, schema_definition, example_input FROM schemas ORDER BY name'
        );
      } else throw e;
    }
    const rows = result.rows.map((r: SchemaDbRow) => ({
      ...r,
      example_inputs: normalizeExampleInputs(r),
    }));
    res.json(rows);
  } catch (error) {
    console.error('Error fetching schemas:', error);
    res.status(500).json({ error: 'Failed to fetch schemas' });
  }
});

// GET single schema by ID
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const result = await pool.query(
      'SELECT * FROM schemas WHERE id = $1',
      [req.params.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Schema not found' });
    }
    const r = result.rows[0] as SchemaDbRow;
    const row = {
      ...r,
      example_inputs: normalizeExampleInputs(r),
    };
    res.json(row);
  } catch (error) {
    console.error('Error fetching schema:', error);
    res.status(500).json({ error: 'Failed to fetch schema' });
  }
});

export default router;
