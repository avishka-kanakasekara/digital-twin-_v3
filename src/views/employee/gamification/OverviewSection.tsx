import React from 'react';
import { Award, CheckCircle2, Flame, ShieldCheck, Sparkles, Target, Trophy, Zap } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type {
  Achievement,
  GamificationPrivacy,
  GamificationProfile,
  GeneratedMission,
  StreakData,
  XPLedgerEntry,
} from '../../../lib/api/gamification';
import { SectionCard } from '../../../components/ui/SectionCard';
import { StatCard } from '../../../components/ui/StatCard';
import { EmptyState } from '../../../components/ui/EmptyState';

interface OverviewSectionProps {
  profile: GamificationProfile;
  streak?: StreakData;
  missions: GeneratedMission[];
  ledger: XPLedgerEntry[];
  achievements: Achievement[];
  privacy?: GamificationPrivacy;
  checkingIn: boolean;
  onDailyCheckin: () => Promise<void>;
  onNavigateTab: (tab: string) => void;
}

export const OverviewSection: React.FC<OverviewSectionProps> = ({
  profile,
  streak,
  missions,
  ledger,
  achievements,
  privacy,
  checkingIn,
  onDailyCheckin,
  onNavigateTab,
}) => {
  const navigate = useNavigate();
  const nextMission = missions.find((m) => m.status === 'active');
  const upcomingAchievements = achievements.filter((a) => !a.unlocked_at).slice(0, 3);
  const recentLedger = ledger.slice(0, 5);
  const progressPct = Math.min(
    100,
    Math.round(((profile.total_xp_earned || 0) / Math.max(1, profile.next_level_xp || 1000)) * 100)
  );
  const showRank = privacy?.leaderboard_opt_in !== false && !privacy?.hide_my_rank;

  return (
    <div className="space-y-5">
      {/* Top KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Level & Title"
          value={`Lv. ${profile.level}`}
          hint={profile.title || 'Newcomer'}
          icon={<Trophy size={18} />}
        />
        <StatCard
          label="Lifetime XP"
          value={(profile.total_xp_earned || 0).toLocaleString()}
          hint={`${Math.max(0, (profile.next_level_xp || 1000) - (profile.total_xp_earned || 0)).toLocaleString()} XP to next level`}
          icon={<Zap size={18} />}
        />
        <StatCard
          label="Spendable Points"
          value={(profile.points_balance ?? profile.xp ?? 0).toLocaleString()}
          hint="Use in Rewards without lowering level"
          icon={<Sparkles size={18} />}
        />
        <StatCard
          label="Active Streak"
          value={`${streak?.current_streak ?? profile.streak_days ?? 0}d`}
          hint={
            streak?.grace_active
              ? '1-day grace active · no reset'
              : `${profile.streak_freezes ?? streak?.streak_freezes ?? 0} earned freezes`
          }
          icon={<Flame size={18} />}
        />
      </div>

      {/* Level Progress + Daily Check-in + Opt-in Rank */}
      <SectionCard
        title="Momentum & Level Progress"
        subtitle={`Level ${profile.level} · ${profile.title}`}
        icon={<Trophy size={18} />}
        action={
          <button
            type="button"
            disabled={checkingIn}
            onClick={() => void onDailyCheckin()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-50"
          >
            <CheckCircle2 size={14} /> {checkingIn ? 'Checking in…' : 'Daily Check-in (+25 XP)'}
          </button>
        }
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>{(profile.total_xp_earned || 0).toLocaleString()} XP earned</span>
            <span>Next level: {(profile.next_level_xp || 1000).toLocaleString()} XP ({progressPct}%)</span>
          </div>
          <div className="h-3 rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 transition-all"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          {showRank && profile.company_rank ? (
            <div className="flex items-center justify-between pt-2 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck size={14} className="text-emerald-600" />
                Company Rank: <strong className="text-slate-900">#{profile.company_rank}</strong>
                {profile.total_players ? ` of ${profile.total_players}` : ''}
              </span>
              <button
                type="button"
                onClick={() => onNavigateTab('leaderboard')}
                className="text-blue-600 font-semibold hover:underline"
              >
                View Leaderboard →
              </button>
            </div>
          ) : (
            <p className="text-xs text-slate-500 pt-1">
              Leaderboard rank hidden per your privacy preferences.
            </p>
          )}
        </div>
      </SectionCard>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Next Mission */}
        <SectionCard
          title="Next Recommended Mission"
          subtitle="Generated from your real Twin activity"
          icon={<Target size={18} />}
          action={
            <button
              type="button"
              onClick={() => onNavigateTab('missions')}
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              All Missions
            </button>
          }
        >
          {nextMission ? (
            <div className="rounded-xl border border-slate-200 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-blue-50 text-blue-700">
                  {nextMission.cadence}
                </span>
                <span className="text-xs font-bold text-emerald-700">+{nextMission.xp_reward} XP</span>
              </div>
              <p className="text-sm font-bold text-slate-900">{nextMission.title}</p>
              <p className="text-xs text-slate-600">{nextMission.description}</p>
              <button
                type="button"
                onClick={() => navigate(nextMission.deep_link)}
                className="mt-2 inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
              >
                Go to Activity →
              </button>
            </div>
          ) : (
            <EmptyState
              title="All current missions completed"
              description="New daily and weekly missions appear automatically as you progress."
            />
          )}
        </SectionCard>

        {/* Recent XP Ledger */}
        <SectionCard
          title="Recent XP Ledger"
          subtitle="Unified across Personal, Career, Learning, and Challenges"
          icon={<Zap size={18} />}
          action={
            <button
              type="button"
              onClick={() => onNavigateTab('history')}
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              Full History
            </button>
          }
        >
          {recentLedger.length === 0 ? (
            <EmptyState title="No XP entries yet" description="Complete a check-in, learning item, or milestone." />
          ) : (
            <div className="space-y-2">
              {recentLedger.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 truncate">
                      {entry.emoji || '⚡'} {entry.reason}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Module: <span className="font-medium capitalize">{entry.source_module}</span> ·{' '}
                      {new Date(entry.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <span
                    className={`font-bold shrink-0 ${
                      entry.amount >= 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {entry.amount >= 0 ? `+${entry.amount}` : entry.amount} XP
                  </span>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      {/* Upcoming Achievements */}
      <SectionCard
        title="Upcoming Achievements"
        subtitle="Milestones close to unlocking"
        icon={<Award size={18} />}
        action={
          <button
            type="button"
            onClick={() => onNavigateTab('achievements')}
            className="text-xs font-semibold text-blue-600 hover:underline"
          >
            Gallery
          </button>
        }
      >
        {upcomingAchievements.length === 0 ? (
          <EmptyState title="All listed achievements unlocked" description="Check back for new badges." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {upcomingAchievements.map((ach) => (
              <div key={ach.id} className="rounded-xl border border-slate-200 p-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-lg">{ach.emoji}</span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold text-[10px]">
                    {ach.rarity}
                  </span>
                </div>
                <p className="font-bold text-slate-900">{ach.name}</p>
                <p className="text-slate-500">{ach.description}</p>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
};
