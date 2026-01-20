-- Create database (run this manually first)
-- CREATE DATABASE json_converter;

-- Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Table for predefined schemas
CREATE TABLE IF NOT EXISTS schemas (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    schema_definition JSONB NOT NULL,
    example_input TEXT,
    example_inputs JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Add example_inputs for existing DBs; backfill from example_input
ALTER TABLE schemas ADD COLUMN IF NOT EXISTS example_inputs JSONB;
UPDATE schemas SET example_inputs = jsonb_build_array(example_input)
  WHERE (example_inputs IS NULL OR example_inputs = '[]'::jsonb) AND example_input IS NOT NULL;

-- Table for conversion history
CREATE TABLE IF NOT EXISTS conversions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    schema_id UUID REFERENCES schemas(id) ON DELETE SET NULL,
    input_text TEXT NOT NULL,
    output_json JSONB,
    validation_status VARCHAR(50) DEFAULT 'pending',
    error_message TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_conversions_created_at ON conversions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_conversions_schema_id ON conversions(schema_id);

-- Insert or update default schemas (6 examples each)
INSERT INTO schemas (name, description, schema_definition, example_inputs) VALUES
(
    'meeting',
    'Meeting/Appointment information',
    '{
        "type": "object",
        "properties": {
            "title": {"type": "string"},
            "client": {"type": "string"},
            "datetime": {"type": "string", "format": "ISO8601"},
            "budget_eur": {"type": "number"},
            "topics": {"type": "array", "items": {"type": "string"}},
            "location": {"type": "string"},
            "attendees": {"type": "array", "items": {"type": "string"}}
        },
        "required": ["title", "datetime"]
    }'::jsonb,
    '["Meeting with Acme Corp tomorrow at 3pm, budget 5000 EUR, topics: pricing and features","Call with Beta Inc next Monday 10:00, 2k budget, discuss contract renewal","Lunch meeting John Smith, Friday at noon, no budget, location: Downtown Café","Quarterly review: TechStart Ltd, March 15 9am, 15000 EUR, topics: Q1 results, roadmap","Workshop \"AI in Sales\" – Client: InnovateCo, Dec 10 14:00, 8000, 20 attendees","Quick sync with Design Team, tomorrow 4:30 pm, 0 budget, topics: wireframes, prototypes"]'::jsonb
),
(
    'task',
    'Task/Todo item',
    '{
        "type": "object",
        "properties": {
            "title": {"type": "string"},
            "description": {"type": "string"},
            "priority": {"type": "string", "enum": ["low", "medium", "high", "urgent"]},
            "due_date": {"type": "string", "format": "ISO8601"},
            "assignee": {"type": "string"},
            "tags": {"type": "array", "items": {"type": "string"}},
            "estimated_hours": {"type": "number"}
        },
        "required": ["title"]
    }'::jsonb,
    '["Fix login bug, high priority, due tomorrow, assign to John, ~2 hours","Update docs for API v2, medium, due next week, ~4h","Review PR #234, low priority, EOD","Refactor payment module – urgent, due Friday, assign Sarah, 1.5 days","Schedule demo with client, medium, this week, 30 min","Deploy to staging, high, today, DevOps"]'::jsonb
),
(
    'contact',
    'Contact/Person information',
    '{
        "type": "object",
        "properties": {
            "name": {"type": "string"},
            "email": {"type": "string", "format": "email"},
            "phone": {"type": "string"},
            "company": {"type": "string"},
            "position": {"type": "string"},
            "notes": {"type": "string"}
        },
        "required": ["name"]
    }'::jsonb,
    '["John Doe, john@example.com, +1234567890, works at Acme as CTO","Jane Smith | jane.s@startup.io | 555-0123 | CEO @ TechVentures","Mike Johnson, mike.j@corp.com, Acme Inc, Product Manager, note: prefers email","Anna Lee / anna.lee@design.co / +44 20 7946 0958 / Lead Designer at StudioX","Bob Wilson – bwilson@consulting.com – Partner, McKinsey, (501) 555-0199","Sara Chen: sara.chen@ai-lab.org, +81-3-1234-5678, Research Director, MIT AI Lab"]'::jsonb
),
(
    'deal',
    'Business deal/opportunity',
    '{
        "type": "object",
        "properties": {
            "client": {"type": "string"},
            "value_eur": {"type": "number"},
            "status": {"type": "string", "enum": ["prospect", "negotiation", "closed", "lost"]},
            "close_date": {"type": "string", "format": "ISO8601"},
            "description": {"type": "string"},
            "products": {"type": "array", "items": {"type": "string"}}
        },
        "required": ["client", "value_eur"]
    }'::jsonb,
    '["Deal with TechCorp, 50k EUR, negotiation stage, closing next month, products: SaaS platform","Acme Inc – 120k, prospect, first meeting next week, Enterprise license","Beta Solutions: 25k EUR, closed, signed yesterday, products: Support, Training","InnovateCo 200k prospect, discovery call tomorrow, full suite + custom dev","Design Studio – 15k, lost, chose competitor, note: re-engage in 6 months","Global Systems Ltd, 500k, negotiation, close_date: end of Q2, products: Platform, Integration, 24/7 support"]'::jsonb
)
ON CONFLICT (name) DO UPDATE SET example_inputs = EXCLUDED.example_inputs;

-- Ensure task schema has only "title" as required (priority is optional)
UPDATE schemas
SET schema_definition = jsonb_set(schema_definition, '{required}', '["title"]'::jsonb)
WHERE name = 'task';
