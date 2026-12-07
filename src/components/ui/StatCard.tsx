import React from 'react';

interface StatCardProps {
  label: string;
  value: React.ReactNode;
  hint?: string;
  icon?: React.ReactNode;
  onClick?: () => void;
  tone?: 'default' | 'blue' | 'emerald' | 'amber' | 'violet';
}

const TONE_MAP: Record<NonNullable<StatCardProps['tone']>, string> = {
  default: 'border-slate-200 bg-white',
  blue: 'border-blue-200/80 bg-blue-50/40',
  emerald: 'border-emerald-200/80 bg-emerald-50/40',
  amber: 'border-amber-200/80 bg-amber-50/40',
  violet: 'border-violet-200/80 bg-violet-50/40',
};

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  hint,
  icon,
  onClick,
  tone = 'default',
}) => {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      className={`text-left rounded-xl border p-4 transition-all ${TONE_MAP[tone]} ${
        onClick ? 'hover:border-blue-300 hover:shadow-sm cursor-pointer' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wide">
        <span className="truncate">{label}</span>
        {icon && <span className="text-slate-400 shrink-0">{icon}</span>}
      </div>
      <div className="mt-1.5 text-2xl font-bold text-slate-900 tracking-tight">{value}</div>
      {hint && <p className="mt-1 text-xs text-slate-500 truncate">{hint}</p>}
    </Tag>
  );
};

