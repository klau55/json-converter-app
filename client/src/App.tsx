import { useState, useEffect } from 'react';
import axios, { type AxiosResponse } from 'axios';
import ConverterForm from './components/ConverterForm.tsx';
import ConversionHistory from './components/ConversionHistory.tsx';
import type {
  Schema,
  Conversion,
  ConversionInput,
  ConversionsListResponse,
} from './types';
import './App.css';

const API_BASE = import.meta.env.VITE_API_URL ?? '/api';

/** Retry on connection refused / 5xx (e.g. server still starting). */
async function fetchWithRetry<T>(
  fn: () => Promise<AxiosResponse<T>>,
  retries = 6,
  delayMs = 800
): Promise<AxiosResponse<T>> {
  for (let i = 0; i < retries; i++) {
    try {
      return await fn();
    } catch (err: unknown) {
      const e = err as { response?: { status?: number } };
      const isRetryable = !e.response || (e.response.status ?? 0) >= 500;
      if (i === retries - 1 || !isRetryable) throw err;
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw new Error('fetchWithRetry: unreachable');
}

const LIMIT = 10;

function App() {
  const [schemas, setSchemas] = useState<Schema[]>([]);
  const [conversions, setConversions] = useState<Conversion[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [refreshKey, setRefreshKey] = useState(0);

  const loadConversions = async (p: number) => {
    setLoading(true);
    try {
      const response = await fetchWithRetry<ConversionsListResponse>(() =>
        axios.get(`${API_BASE}/conversions?page=${p}&limit=${LIMIT}`)
      );
      setConversions(response.data.conversions);
      setTotal(response.data.total);
      setError(null);
    } catch (err) {
      console.error('Error loading conversions', err);
      setError('Failed to load conversion history');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSchemas();
  }, []);

  useEffect(() => {
    loadConversions(page);
  }, [page, refreshKey]);

  const loadSchemas = async () => {
    try {
      const response = await fetchWithRetry<Schema[]>(() =>
        axios.get(`${API_BASE}/schemas`)
      );
      setSchemas(response.data);
      setError(null);
    } catch (err) {
      console.error('Error loading schemas:', err);
      setError('Failed to load schemas');
    }
  };

  const handleConversion = async (data: ConversionInput): Promise<Conversion> => {
    const response = await fetchWithRetry<Conversion>(
      () => axios.post(`${API_BASE}/conversions`, data),
      4,
      1000
    );
    if (page === 1) setRefreshKey((k) => k + 1);
    else setPage(1);
    return response.data;
  };

  return (
    <div className="app">
      <header className="app-header">
        <h1>JSON Converter Assistant</h1>
        <p className="subtitle">
          Convert natural language into clean, structured JSON
        </p>
      </header>

      {error && <div className="error-banner">{error}</div>}

      <div className="app-content">
        <ConverterForm schemas={schemas} onConversion={handleConversion} />
        <ConversionHistory
          conversions={conversions}
          loading={loading}
          page={page}
          totalPages={Math.ceil(total / LIMIT) || 1}
          onPageChange={setPage}
        />
      </div>
    </div>
  );
}

export default App;
