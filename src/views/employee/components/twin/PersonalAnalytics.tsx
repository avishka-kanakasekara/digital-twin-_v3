import React from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, BookOpen, Sparkles, TrendingUp } from 'lucide-react';
import { useAnalytics, useSkills } from '../../../../hooks/twin';
import { SectionCard } from '../../../../components/ui/SectionCard';
import { ErrorState } from '../../../../components/ui/ErrorState';
import { EmptyState } from '../../../../components/ui/EmptyState';

interface PersonalAnalyticsProps {
  employeeId: string;
}

interface ProductivityPoint {
  period?: string;
  month?: string;
  score?: number;
  xp?: number;
  learning_hours?: number;
  projects?: number;
}

interface AIInsightItem {
  category?: string;
  title?: string;
  description?: string;
  impact?: string;
}

export const PersonalAnalytics: React.FC<PersonalAnalyticsProps> = ({ employeeId }) => {
  const { analyticsQuery, aiInsightsQuery } = useAnalytics(employeeId);
  const { skillsQuery } = useSkills(employeeId);

  if (analyticsQuery.isLoading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="h-56 rounded-2xl bg-slate-200/70 animate-pulse" />
        <div className="h-44 rounded-2xl bg-slate-200/60 animate-pulse" />
      </div>
    );
  }

  if (analyticsQuery.isError) {
    return (
      <ErrorState
        title="Could not load personal analytics"
        message={
          analyticsQuery.error instanceof Error ? analyticsQuery.error.message : 'Request failed.'
        }
        onRetry={() => analyticsQuery.refetch()}
      />
    );
  }

  const rawAnalytics = (analyticsQuery.data ?? {}) as {
    productivity?: ProductivityPoint[];
    xp_trend?: ProductivityPoint[];
    learning_hours?: ProductivityPoint[];
  };
  const productivityData = (rawAnalytics.productivity ?? rawAnalytics.xp_trend ?? []).map((p, i) => ({
    label: p.period || p.month || `P${i + 1}`,
    score: Number(p.score ?? p.xp ?? 0),
    hours: Number(p.learning_hours ?? 0),
  }));

  const skillBars = (skillsQuery.data ?? [])
    .slice()
    .sort((a, b) => b.proficiency - a.proficiency)
    .slice(0, 8)
    .map((s) => ({
      name: s.name.length > 14 ? `${s.name.slice(0, 12)}…` : s.name,
      proficiency: s.proficiency,
    }));

  const aiData = (aiInsightsQuery.data ?? {}) as {
    summary?: string;
    insights?: AIInsightItem[];
    sources_used?: string[];
  };
  const insights = aiData.insights ?? [];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <SectionCard
          title="Productivity & XP Trajectory"
          subtitle="Performance & learning momentum across recent periods"
          icon={<TrendingUp size={18} />}
        >
          {productivityData.length === 0 ? (
            <EmptyState
              title="Not enough trend data yet"
              description="Complete check-ins, learning modules, and projects to populate your trend line."
            />
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={productivityData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="score"
                    stroke="#2563eb"
                    fill="#3b82f6"
                    fillOpacity={0.15}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="Top Skills Profile (1–10)"
          subtitle="Current verified & self-reported proficiency across your core capabilities"
          icon={<BarChart3 size={18} />}
        >
          {skillBars.length === 0 ? (
            <EmptyState
              title="No skills to chart"
              description="Add skills in Skill DNA or upload a document in Knowledge."
            />
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={skillBars} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis domain={[0, 10]} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Bar dataKey="proficiency" fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </SectionCard>
      </div>

      <SectionCard
        title="AI Twin Insights"
        subtitle="Grounded analysis with explicit data sources"
        icon={<Sparkles size={18} />}
      >
        {aiInsightsQuery.isLoading ? (
          <div className="h-24 rounded-xl bg-slate-100 animate-pulse" />
        ) : aiInsightsQuery.isError ? (
          <ErrorState
            compact
            message={
              aiInsightsQuery.error instanceof Error
                ? aiInsightsQuery.error.message
                : 'Could not generate AI insights.'
            }
            onRetry={() => aiInsightsQuery.refetch()}
          />
        ) : insights.length === 0 && !aiData.summary ? (
          <EmptyState
            title="No AI insights generated yet"
            description="Add skills, projects, or documents to unlock personalized twin insights."
          />
        ) : (
          <div className="space-y-3">
            {aiData.summary && (
              <p className="text-sm text-slate-700 leading-relaxed bg-slate-50 rounded-xl p-3.5 border border-slate-200">
                {aiData.summary}
              </p>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {insights.map((ins, idx) => (
                <div
                  key={`${ins.title ?? 'ins'}-${idx}`}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">{ins.title || ins.category || 'Insight'}</span>
                    {ins.impact && (
                      <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-semibold">
                        {ins.impact}
                      </span>
                    )}
                  </div>
                  <p className="text-slate-600 leading-relaxed">{ins.description}</p>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-2 flex-wrap pt-1 text-[11px] text-slate-500">
              <BookOpen size={12} />
              <span>Sources used:</span>
              {(aiData.sources_used && aiData.sources_used.length > 0
                ? aiData.sources_used
                : ['Skills', 'Projects', 'Knowledge Sources']
              ).map((src) => (
                <span key={src} className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                  {src}
                </span>
              ))}
            </div>
          </div>
        )}
      </SectionCard>
    </div>
  );
};
