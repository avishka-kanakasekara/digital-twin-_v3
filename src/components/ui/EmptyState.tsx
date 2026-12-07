import React from 'react';

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
}) => (
  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-5 py-8 text-center flex flex-col items-center justify-center gap-2">
    {icon && <div className="text-slate-400 mb-1">{icon}</div>}
    <p className="text-sm font-semibold text-slate-800">{title}</p>
    {description && <p className="text-xs text-slate-500 max-w-md">{description}</p>}
    {action && <div className="mt-2">{action}</div>}
  </div>
);

