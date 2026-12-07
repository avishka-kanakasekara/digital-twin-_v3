import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Bot, Crosshair, Trophy, Brain } from 'lucide-react';
import { EmployeeSelector } from '../../../components/EmployeeSelector';
import { ErrorState } from '../../../components/ui/ErrorState';
import { useAuth } from '../../../contexts/AuthContext';
import './employeeHub.css';

const HUBS = [
  { path: '/employee-twin', label: 'Dashboard', icon: <Bot size={13} /> },
  { path: '/career-coach', label: 'Career Coach', icon: <Crosshair size={13} /> },
  { path: '/gamification-hub', label: 'Gamification', icon: <Trophy size={13} /> },
  { path: '/learning-hub', label: 'Learning', icon: <Brain size={13} /> },
];

interface EmployeeHubShellProps {
  kicker: string;
  title: string;
  subtitle: string;
  accent?: string;
  accent2?: string;
  actions?: React.ReactNode;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  children: React.ReactNode;
}

export const EmployeeHubShell: React.FC<EmployeeHubShellProps> = ({
  kicker,
  title,
  subtitle,
  accent = '#3b82f6',
  accent2 = '#8b5cf6',
  actions,
  loading,
  error,
  onRetry,
  children,
}) => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user } = useAuth();
  const isAdmin =
    user?.access_role === 'admin' ||
    user?.access_role === 'hr' ||
    user?.access_role === 'organization';

  return (
    <div
      className="employee-hub"
      style={
        {
          '--hub-accent': accent,
          '--hub-accent-2': accent2,
          '--hub-glow': `${accent}33`,
        } as React.CSSProperties
      }
    >
      <header className="hub-hero">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5 relative z-10">
          <div className="min-w-0">
            <div className="hub-kicker">{kicker}</div>
            <h1 className="hub-title">{title}</h1>
            <p className="hub-sub">{subtitle}</p>
            <nav aria-label="Employee Twin modules" className="hub-switcher">
              {HUBS.map((hub) => {
                const active = pathname === hub.path;
                return (
                  <button
                    key={hub.path}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    className={`hub-chip ${active ? 'is-active' : ''}`}
                    onClick={() => navigate(hub.path)}
                  >
                    {hub.icon} {hub.label}
                  </button>
                );
              })}
            </nav>
          </div>
          {(isAdmin || actions) && (
            <div className="flex flex-col items-stretch lg:items-end gap-3">
              {isAdmin && (
                <div className="bg-white/80 border border-slate-200 rounded-xl px-3 py-2 shadow-sm">
                  <EmployeeSelector />
                </div>
              )}
              {actions && <div className="hub-actions">{actions}</div>}
            </div>
          )}
        </div>
      </header>

      {error && (
        <ErrorState
          title="Unable to load live twin data"
          message={error}
          onRetry={onRetry}
        />
      )}

      {loading ? (
        <div className="space-y-4" aria-busy="true" aria-label="Loading live twin data">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-24 rounded-2xl bg-slate-200/70 animate-pulse border border-slate-200"
              />
            ))}
          </div>
          <div className="h-56 rounded-2xl bg-slate-200/60 animate-pulse border border-slate-200" />
        </div>
      ) : (
        children
      )}
    </div>
  );
};
