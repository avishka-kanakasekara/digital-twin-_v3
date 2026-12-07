import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Brain,
  CheckCircle2,
  Crosshair,
  Flame,
  HandHeart,
  Loader2,
  RefreshCw,
  Sparkles,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import type { TwinBundle } from '../../../../lib/api/twin';
import type { TwinFocusItem } from '../../../../lib/api/employee';
import { useDailyCheckin } from '../../../../hooks/twin';
import { useToast } from '../../../../components/ui/Toast';
import { SectionCard } from '../../../../components/ui/SectionCard';
import { StatCard } from '../../../../components/ui/StatCard';
import { ProgressRing } from '../../../../components/ui/ProgressRing';
import { ErrorState } from '../../../../components/ui/ErrorState';
import { EmptyState } from '../../../../components/ui/EmptyState';

interface TwinCommandCenterProps {
  employeeId: string;
  bundle: TwinBundle;
  onRetry: () => void;
  onNavigateTab: (tab: 'skills' | 'projects' | 'knowledge' | 'peers' | 'insights' | 'privacy') => void;
}

const HUB_ICON: Record<string, React.ReactNode> = {
  career: <Crosshair size={14} />,
  learning: <Brain size={14} />,
  gamification: <Trophy size={14} />,
  peers: <HandHeart size={14} />,
  dashboard: <Sparkles size={14} />,
};

function timeAgo(iso?: string | null): string {
  if (!iso) return '';
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '';
  const mins = Math.max(1, Math.round((Date.now() - t) / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

export const TwinCommandCenter: React.FC<TwinCommandCenterProps> = ({
  employeeId,
  bundle,
  onRetry,
  onNavigateTab,
}) => {
  const navigate = useNavigate();
  const toast = useToast();
  const checkin = useDailyCheckin(employeeId);

  const health = bundle.health.data;
  const career = bundle.career.data;
  const learning = bundle.learning.data;
  const game = bundle.gamification.data;
  const social = bundle.social.data;
  const weeklyFocus = bundle.weekly_focus.data ?? [];
  const timeline = bundle.timeline.data ?? [];

  const handleCheckin = async () => {
    try {
      const res = await checkin.mutateAsync();
      toast.success(
        res.already ? 'Already checked in today' : `Checked in (+${res.xp_awarded} XP)`,
        res.already ? 'Your streak is safe.' : 'Your daily streak and XP have been updated.'
      );
    } catch (err) {
      toast.error('Daily check-in failed', err instanceof Error ? err.message : 'Please try again.');
    }
  };

  const handleFocusClick = async (item: TwinFocusItem) => {
    if (item.action === 'checkin') {
      await handleCheckin();
      return;
    }
    if (item.id === 'give-rec' || item.hub === 'peers') {
      onNavigateTab('peers');
      return;
    }
    if (item.href.startsWith('/employee-twin?tab=skills')) {
      onNavigateTab('skills');
      return;
    }
    navigate(item.href);
  };

  const xpPct = game
    ? Math.min(100, Math.round(((game.xp || 0) / Math.max(1, game.next_level_xp || 1)) * 100))
    : 0;

  return (
    <div className="space-y-5">
      {bundle.data_quality.is_partial && (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle size={16} className="text-amber-600 shrink-0" />
            <span>
              Some twin blocks returned errors ({bundle.data_quality.degraded_blocks.join(', ')}).
              Other modules remain live.
            </span>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-300 bg-white font-semibold hover:bg-amber-100"
          >
            <RefreshCw size={12} /> Refresh
          </button>
        </div>
      )}

      {/* Hero: Health Ring + Today's Next Best Action + Daily Check-in */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <SectionCard
          title="Twin Health"
          subtitle="Coverage 40% · Evidence quality 30% · Freshness 30%"
          icon={<Sparkles size={18} />}
          className="lg:col-span-5"
        >
          {bundle.health.status === 'error' || !health ? (
            <ErrorState
              compact
              message={bundle.health.error || 'Could not compute twin health.'}
              onRetry={onRetry}
            />
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <ProgressRing
                  value={health.score}
                  size={96}
                  sublabel={health.quality_label}
                  color={health.score >= 80 ? '#10b981' : health.score >= 60 ? '#2563eb' : '#f59e0b'}
                />
                <div className="flex-1 space-y-2 text-xs">
                  <div>
                    <div className="flex justify-between font-medium text-slate-700">
                      <span>Coverage (profile + evidence)</span>
                      <span>{health.coverage_score}/40</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 mt-1 overflow-hidden">
                      <div
                        className="h-full bg-blue-600 rounded-full"
                        style={{ width: `${Math.min(100, (health.coverage_score / 40) * 100)}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between font-medium text-slate-700">
                      <span>Evidence quality ({health.verified_skills_count}/{health.total_skills_count} verified)</span>
                      <span>{health.evidence_quality_score}/30</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 mt-1 overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 rounded-full"
                        style={{ width: `${Math.min(100, (health.evidence_quality_score / 30) * 100)}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between font-medium text-slate-700">
                      <span>Freshness (validation recency)</span>
                      <span>{health.freshness_score}/30</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 mt-1 overflow-hidden">
                      <div
                        className="h-full bg-violet-600 rounded-full"
                        style={{ width: `${Math.min(100, (health.freshness_score / 30) * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {health.what_to_add_next.length > 0 && (
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1.5">
                    What to add next
                  </p>
                  <ul className="space-y-1 text-xs text-slate-700 list-disc list-inside">
                    {health.what_to_add_next.slice(0, 3).map((tip) => (
                      <li key={tip}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="Today's Next Best Action"
          subtitle="Unified priorities from Career, Learning, Knowledge, and XP"
          icon={<Target size={18} />}
          className="lg:col-span-7"
          action={
            <button
              type="button"
              disabled={checkin.isPending || Boolean(game?.checked_in_today)}
              onClick={handleCheckin}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-55 transition-colors"
            >
              {checkin.isPending ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <CheckCircle2 size={14} />
              )}
              {game?.checked_in_today ? 'Checked in today' : 'Daily check-in +25 XP'}
            </button>
          }
        >
          {bundle.weekly_focus.status === 'error' ? (
            <ErrorState
              compact
              message={bundle.weekly_focus.error || 'Could not load weekly focus.'}
              onRetry={onRetry}
            />
          ) : weeklyFocus.length === 0 ? (
            <EmptyState
              title="You are caught up for this week"
              description="Enrich your Skill DNA or take a new challenge in Gamification Hub."
            />
          ) : (
            <div className="space-y-2.5">
              {weeklyFocus.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleFocusClick(item)}
                  className="w-full text-left rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-blue-50/40 px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                      {HUB_ICON[item.hub] || <Target size={14} />}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{item.title}</p>
                      <p className="text-xs text-slate-500 truncate">{item.detail}</p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 shrink-0">
                    {item.meta || item.cta} <ArrowRight size={13} />
                  </span>
                </button>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      {/* 4 Unified Module Snapshots */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {bundle.career.status === 'error' ? (
          <ErrorState compact message={bundle.career.error || 'Career unavailable'} onRetry={onRetry} />
        ) : (
          <StatCard
            tone="blue"
            label="Career Readiness"
            icon={<Crosshair size={15} />}
            value={career?.has_goal ? `${career.readiness_score}%` : 'No goal'}
            hint={
              career?.top_gap
                ? `Top gap: ${career.top_gap.skill} (${career.top_gap.current_level}→${career.top_gap.target_level})`
                : career?.target_role || 'Set a target role in Career Coach'
            }
            onClick={() => navigate('/career-coach')}
          />
        )}

        {bundle.learning.status === 'error' ? (
          <ErrorState compact message={bundle.learning.error || 'Learning unavailable'} onRetry={onRetry} />
        ) : (
          <StatCard
            tone="emerald"
            label="Learning Plan"
            icon={<Brain size={15} />}
            value={
              learning?.active_plan
                ? `${learning.active_plan.progress}%`
                : `${learning?.courses_completed ?? 0} done`
            }
            hint={
              learning?.next_item
                ? `Next: ${learning.next_item.title}${learning.mandatory_due ? ` · ${learning.mandatory_due} mandatory` : ''}`
                : `${learning?.assessments_passed ?? 0} assessments passed`
            }
            onClick={() => navigate('/learning-hub')}
          />
        )}

        {bundle.gamification.status === 'error' ? (
          <ErrorState compact message={bundle.gamification.error || 'Gamification unavailable'} onRetry={onRetry} />
        ) : (
          <StatCard
            tone="amber"
            label={`Level ${game?.level ?? 1} · ${game?.title ?? 'Newcomer'}`}
            icon={<Trophy size={15} />}
            value={`${(game?.xp ?? 0).toLocaleString()} XP`}
            hint={`${game?.streak_days ?? 0}d streak · ${xpPct}% to next level`}
            onClick={() => navigate('/gamification-hub')}
          />
        )}

        {bundle.social.status === 'error' ? (
          <ErrorState compact message={bundle.social.error || 'Peers unavailable'} onRetry={onRetry} />
        ) : (
          <StatCard
            tone="violet"
            label="Peer Recognition"
            icon={<HandHeart size={15} />}
            value={social?.received ?? 0}
            hint={
              social?.latest_from
                ? `Latest from ${social.latest_from}`
                : `${social?.given ?? 0} given to teammates`
            }
            onClick={() => onNavigateTab('peers')}
          />
        )}
      </div>

      {/* XP Bar + Unified Activity Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <SectionCard
          title="Unified Activity Timeline"
          subtitle="Live events across Skills, Projects, Knowledge, Career, Learning, and XP"
          icon={<Flame size={18} />}
          className="lg:col-span-12"
          action={
            game ? (
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <Zap size={13} className="text-amber-500" />
                <span>{xpPct}% to Level {(game.level || 1) + 1}</span>
              </div>
            ) : undefined
          }
        >
          {bundle.timeline.status === 'error' ? (
            <ErrorState
              compact
              message={bundle.timeline.error || 'Could not load timeline.'}
              onRetry={onRetry}
            />
          ) : timeline.length === 0 ? (
            <EmptyState
              title="No twin activity yet"
              description="Complete a daily check-in, add a skill, or finish a learning module to start your timeline."
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {timeline.slice(0, 10).map((entry) => (
                <li
                  key={entry.id}
                  className="py-2.5 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-semibold uppercase tracking-wide shrink-0">
                      {entry.module}
                    </span>
                    <span className="font-medium text-slate-900 truncate">{entry.title}</span>
                    {entry.detail && (
                      <span className="text-xs text-slate-500 truncate hidden sm:inline">
                        · {entry.detail}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {entry.xp_delta ? (
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
                        +{entry.xp_delta} XP
                      </span>
                    ) : null}
                    <span className="text-xs text-slate-400">{timeAgo(entry.created_at)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
    </div>
  );
};
