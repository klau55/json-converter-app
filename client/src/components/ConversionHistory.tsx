import { useState } from 'react';
import type { Conversion } from '../types';
import './ConversionHistory.css';

// --- Pagination ---
interface PaginationProps {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

const Pagination = ({ page, totalPages, onPageChange }: PaginationProps) => (
  <div className="pagination">
    <button
      type="button"
      className="pagination-btn"
      disabled={page <= 1}
      onClick={() => onPageChange(page - 1)}
    >
      ← Prev
    </button>
    <span className="pagination-info">
      {page} / {totalPages}
    </span>
    <button
      type="button"
      className="pagination-btn"
      disabled={page >= totalPages}
      onClick={() => onPageChange(page + 1)}
    >
      Next →
    </button>
  </div>
);

// --- HistoryHeader (title + pagination when needed) ---
interface HistoryHeaderProps {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

const HistoryHeader = ({ page, totalPages, onPageChange }: HistoryHeaderProps) => (
  <div className="history-header">
    <h2>Conversion History</h2>
    {totalPages > 1 && (
      <Pagination page={page} totalPages={totalPages} onPageChange={onPageChange} />
    )}
  </div>
);

// --- HistoryItem (one conversion card: summary + expandable details) ---
interface HistoryItemProps {
  conversion: Conversion;
  isExpanded: boolean;
  onToggle: () => void;
}

const HistoryItem = ({ conversion, isExpanded, onToggle }: HistoryItemProps) => (
  <div className={`history-item ${isExpanded ? 'expanded' : ''}`}>
    <div className="history-item-summary" onClick={onToggle}>
      <div className="history-item-header">
        <div className="history-item-info">
          <span className="schema-badge">{conversion.schema_name ?? 'Unknown'}</span>
          <span className={`status-badge status-${conversion.validation_status}`}>
            {conversion.validation_status}
          </span>
        </div>
        <div className="history-item-date">{new Date(conversion.created_at).toLocaleString()}</div>
      </div>
      <div className="history-item-preview">
        {conversion.input_text.substring(0, 100)}
        {conversion.input_text.length > 100 && '...'}
      </div>
    </div>

    {isExpanded && (
      <div className="history-item-details">
        <div className="detail-section">
          <h4>Input:</h4>
          <pre className="detail-text">{conversion.input_text}</pre>
        </div>
        {conversion.output_json != null && (
          <div className="detail-section">
            <h4>Output JSON:</h4>
            <pre className="detail-json">{JSON.stringify(conversion.output_json, null, 2)}</pre>
          </div>
        )}
        {conversion.error_message && (
          <div className="detail-section">
            <h4>Error:</h4>
            <div className="error-text">{conversion.error_message}</div>
          </div>
        )}
      </div>
    )}
  </div>
);

// --- ConversionHistory (main) ---
interface ConversionHistoryProps {
  conversions: Conversion[];
  loading: boolean;
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

const ConversionHistory = ({
  conversions,
  loading,
  page,
  totalPages,
  onPageChange,
}: ConversionHistoryProps) => {
  const [selectedConversion, setSelectedConversion] = useState<Conversion | null>(null);

  if (loading) {
    return (
      <div className="history-container">
        <h2>Conversion History</h2>
        <div className="loading">Loading...</div>
      </div>
    );
  }

  return (
    <div className="history-container">
      <HistoryHeader page={page} totalPages={totalPages} onPageChange={onPageChange} />

      {conversions.length === 0 ? (
        <div className="empty-state">No conversions yet.</div>
      ) : (
        <div className="history-list">
          {conversions.map((conv) => (
            <HistoryItem
              key={conv.id}
              conversion={conv}
              isExpanded={selectedConversion?.id === conv.id}
              onToggle={() =>
                setSelectedConversion(selectedConversion?.id === conv.id ? null : conv)
              }
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default ConversionHistory;
