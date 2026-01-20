import {
  useState,
  useEffect,
  type FormEvent,
  type ChangeEvent,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import type { Schema, ConversionInput } from '../types';
import './ConverterForm.css';

// --- Helper: "a*, b, c" from schema ---
const getAvailableFieldsStr = (schema: Schema | undefined): string => {
  if (!schema?.schema_definition) return '';
  const def = schema.schema_definition as {
    properties?: Record<string, unknown>;
    required?: string[];
  };
  const props = def?.properties;
  if (!props || typeof props !== 'object') return '';
  const required = new Set(def.required ?? []);
  return Object.keys(props)
    .map((n) => (required.has(n) ? `${n}*` : n))
    .join(', ');
};

// --- SchemaSelect ---
interface SchemaSelectProps {
  value: string;
  schemas: Schema[];
  onChange: (schemaId: string) => void;
}

const SchemaSelect = ({ value, schemas, onChange }: SchemaSelectProps) => (
  <div className="form-group">
    <label htmlFor="schema">Select Schema:</label>
    <select id="schema" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="__auto__">🎯 Auto-detect</option>
      {schemas.map((s) => (
        <option key={s.id} value={s.id}>
          {s.name} - {s.description}
        </option>
      ))}
    </select>
  </div>
);

// --- SchemaInfo (preview toggle, Load Example, available fields, JSON preview) ---
interface SchemaInfoProps {
  schema: Schema;
  showPreview: boolean;
  onTogglePreview: () => void;
  examples: string[];
  onLoadExample: (e?: ReactMouseEvent<HTMLButtonElement>) => void;
}

const SchemaInfo = ({
  schema,
  showPreview,
  onTogglePreview,
  examples,
  onLoadExample,
}: SchemaInfoProps) => {
  const fieldsStr = getAvailableFieldsStr(schema);
  return (
    <div className="schema-info">
      <div className="schema-info-header">
        <button type="button" onClick={onTogglePreview} className="toggle-schema-btn">
          {showPreview ? '▼' : '▶'} Schema Preview
        </button>
        {examples.length > 0 && (
          <button type="button" onClick={onLoadExample} className="example-btn">
            📝 Load Example
          </button>
        )}
      </div>
      {fieldsStr && (
        <p className="available-fields">
          Available fields: <span className="available-fields-list">{fieldsStr}</span>
          {fieldsStr.includes('*') && (
            <span className="available-fields-hint"> (* = required)</span>
          )}
        </p>
      )}
      {showPreview && (
        <pre className="schema-preview">{JSON.stringify(schema.schema_definition, null, 2)}</pre>
      )}
    </div>
  );
};

// --- InputField ---
interface InputFieldProps {
  value: string;
  onChange: (e: ChangeEvent<HTMLTextAreaElement>) => void;
}

const InputField = ({ value, onChange }: InputFieldProps) => (
  <div className="form-group">
    <label htmlFor="input">Input Text:</label>
    <textarea
      id="input"
      value={value}
      onChange={onChange}
      placeholder="Enter text here"
      rows={8}
      required
    />
  </div>
);

// --- SubmitButton ---
interface SubmitButtonProps {
  loading: boolean;
  isAutoDetect: boolean;
  disabled: boolean;
}

const SubmitButton = ({ loading, isAutoDetect, disabled }: SubmitButtonProps) => (
  <button type="submit" disabled={disabled} className="submit-btn">
    {loading
      ? isAutoDetect
        ? 'Detecting & converting...'
        : 'Converting...'
      : '🔄 Convert to JSON'}
  </button>
);

// --- ConverterForm (main) ---
interface ConverterFormProps {
  schemas: Schema[];
  onConversion: (data: ConversionInput) => Promise<unknown>;
}

const ConverterForm = ({ schemas, onConversion }: ConverterFormProps) => {
  const [selectedSchemaId, setSelectedSchemaId] = useState('');
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSchemaPreview, setShowSchemaPreview] = useState(false);
  const [exampleIndex, setExampleIndex] = useState(0);

  const isAutoDetect = selectedSchemaId === '__auto__' || !selectedSchemaId;
  const selectedSchema = schemas.find((s) => s.id === selectedSchemaId);
  const examples = Array.isArray(selectedSchema?.example_inputs)
    ? selectedSchema.example_inputs
    : [];

  useEffect(() => {
    setExampleIndex(0);
  }, [selectedSchemaId]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) {
      setError('Please enter some text');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await onConversion({
        inputText: inputText.trim(),
        schemaId: isAutoDetect ? undefined : selectedSchemaId,
      });
      setInputText('');
    } catch (err: unknown) {
      const ex = err as { response?: { data?: { error?: string } }; code?: string };
      setError(
        ex.response?.data?.error ??
          (ex.code === 'ERR_NETWORK' || !ex.response
            ? 'Connection error. Please try again.'
            : 'Failed to convert. Please try again.')
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSchemaChange = (schemaId: string) => {
    setSelectedSchemaId(schemaId);
    setError(null);
  };

  const handleExample = (e?: ReactMouseEvent<HTMLButtonElement>) => {
    e?.preventDefault?.();
    if (examples.length === 0) return;
    const i = exampleIndex % examples.length;
    setInputText(String(examples[i] ?? ''));
    setExampleIndex((j) => (j + 1) % examples.length);
  };

  return (
    <div className="converter-form-container">
      <h2>Convert to JSON</h2>

      <form onSubmit={handleSubmit} className="converter-form">
        <SchemaSelect value={selectedSchemaId} schemas={schemas} onChange={handleSchemaChange} />

        {selectedSchema && (
          <SchemaInfo
            schema={selectedSchema}
            showPreview={showSchemaPreview}
            onTogglePreview={() => setShowSchemaPreview((v) => !v)}
            examples={examples}
            onLoadExample={handleExample}
          />
        )}

        <InputField value={inputText} onChange={(e) => setInputText(e.target.value)} />

        {error && <div className="error-message">{error}</div>}

        <SubmitButton
          loading={loading}
          isAutoDetect={isAutoDetect}
          disabled={loading || !inputText.trim()}
        />
      </form>
    </div>
  );
};

export default ConverterForm;
