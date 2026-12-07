import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  compact?: boolean;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  title = 'Could not load data',
  message,
  onRetry,
  retryLabel = 'Retry',
  compact = false,
}) => (
  <div
    role="alert"
    className={`rounded-xl border border-red-200 bg-red-50/90 text-red-900 ${
      compact ? 'px-3.5 py-2.5 flex items-center justify-between gap-3' : 'p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4'
    }`}
  >
    <div className="flex items-start gap-2.5 min-w-0">
      <AlertTriangle size={18} className="text-red-600 shrink-0 mt-0.5" />
      <div className="min-w-0">
        {!compact && <p className="text-sm font-bold text-red-900">{title}</p>}
        <p className="text-xs sm:text-sm text-red-800 break-words">{message}</p>
      </div>
    </div>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-300 bg-white text-red-700 text-xs font-semibold hover:bg-red-100 transition-colors shrink-0"
      >
        <RefreshCw size={13} />
        {retryLabel}
      </button>
    )}
  </div>
);

