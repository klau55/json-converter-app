export interface Schema {
  id: string;
  name: string;
  description?: string;
  schema_definition: object;
  example_input?: string;
  example_inputs?: string[];
}

export interface Conversion {
  id: string;
  schema_id: string;
  input_text: string;
  output_json?: unknown;
  validation_status: string;
  error_message?: string | null;
  created_at: string;
  schema_name?: string;
  schema_auto_detected?: boolean;
}

export interface ConversionInput {
  inputText: string;
  schemaId?: string;
}

export interface ConversionsListResponse {
  conversions: Conversion[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
