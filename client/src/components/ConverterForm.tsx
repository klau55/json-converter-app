import { useState, useEffect, type FormEvent, type MouseEvent as ReactMouseEvent } from 'react';
import type { Schema, ConversionInput } from '../types';
import './ConverterForm.css';

interface ConverterFormProps {
  schemas: Schema[];
  onConversion: (data: ConversionInput) => Promise<unknown>;
}

function ConverterForm({ schemas, onConversion }: ConverterFormProps) {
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
      const e = err as {
        response?: { data?: { error?: string } };
        code?: string;
      };
      const msg =
        e.response?.data?.error ??
        (e.code === 'ERR_NETWORK' || !e.response
          ? 'Connection error. Please try again.'
          : 'Failed to convert. Please try again.');
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  /** Build "Available fields: a*, b, c" from schema_definition.properties and required. */
  const availableFieldsStr = (() => {
    if (!selectedSchema?.schema_definition) return '';
    const def = selectedSchema.schema_definition as {
      properties?: Record<string, unknown>;
      required?: string[];
    };
    const props = def?.properties;
    if (!props || typeof props !== 'object') return '';
    const required = new Set(def.required ?? []);
    const names = Object.keys(props);
    if (names.length === 0) return '';
    return names.map((n) => (required.has(n) ? `${n}*` : n)).join(', ');
  })();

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
        <div className="form-group">
          <label htmlFor="schema">Select Schema:</label>
          <select
            id="schema"
            value={selectedSchemaId}
            onChange={(e) => {
              setSelectedSchemaId(e.target.value);
              setError(null);
            }}
          >
            <option value="__auto__">🎯 Auto-detect</option>
            {schemas.map((schema) => (
              <option key={schema.id} value={schema.id}>
                {schema.name} - {schema.description}
              </option>
            ))}
          </select>
        </div>

        {selectedSchema && (
          <div className="schema-info">
            <div className="schema-info-header">
              <button
                type="button"
                onClick={() => setShowSchemaPreview(!showSchemaPreview)}
                className="toggle-schema-btn"
              >
                {showSchemaPreview ? '▼' : '▶'} Schema Preview
              </button>
              {examples.length > 0 && (
                <button
                  type="button"
                  onClick={handleExample}
                  className="example-btn"
                >
                  📝 Load Example
                </button>
              )}
            </div>
            {availableFieldsStr && (
              <p className="available-fields">
                Available fields: <span className="available-fields-list">{availableFieldsStr}</span>
                {availableFieldsStr.includes('*') && (
                  <span className="available-fields-hint"> (* = required)</span>
                )}
              </p>
            )}
            {showSchemaPreview && (
              <pre className="schema-preview">
                {JSON.stringify(selectedSchema.schema_definition, null, 2)}
              </pre>
            )}
          </div>
        )}

        <div className="form-group">
          <label htmlFor="input">
            Input Text:
          </label>
          <textarea
            id="input"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Enter text here"
            rows={8}
            required
          />
        </div>

        {error && <div className="error-message">{error}</div>}

        <button
          type="submit"
          disabled={loading || !inputText.trim()}
          className="submit-btn"
        >
          {loading
            ? isAutoDetect
              ? 'Detecting & converting...'
              : 'Converting...'
            : '🔄 Convert to JSON'}
        </button>
      </form>
    </div>
  );
}

export default ConverterForm;
