import React, { useState } from 'react';
import { Gift, Shield } from 'lucide-react';
import type { GamificationPrivacy, RewardItem } from '../../../lib/api/gamification';
import { SectionCard } from '../../../components/ui/SectionCard';
import { EmptyState } from '../../../components/ui/EmptyState';

interface RewardsPrivacySectionProps {
  pointsBalance: number;
  rewards: RewardItem[];
  claimedIds: string[];
  claiming: boolean;
  privacy?: GamificationPrivacy;
  savingPrivacy: boolean;
  onClaimReward: (rewardId: string) => Promise<void>;
  onUpdatePrivacy: (patch: Partial<GamificationPrivacy>) => Promise<void>;
}

export const RewardsPrivacySection: React.FC<RewardsPrivacySectionProps> = ({
  pointsBalance,
  rewards,
  claimedIds,
  claiming,
  privacy,
  savingPrivacy,
  onClaimReward,
  onUpdatePrivacy,
}) => {
  const [confirmReward, setConfirmReward] = useState<RewardItem | null>(null);

  return (
    <div className="space-y-5">
      <SectionCard
        title={`Rewards Catalogue (${pointsBalance.toLocaleString()} spendable pts)`}
        subtitle="Redeeming rewards spends points without ever lowering your lifetime XP or level"
        icon={<Gift size={18} />}
      >
        {rewards.length === 0 ? (
          <EmptyState title="No rewards available" description="Check back when HR publishes rewards." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            {rewards.map((rew) => {
              const claimed = claimedIds.includes(rew.id);
              const outOfStock = rew.stock_remaining !== null && rew.stock_remaining !== undefined && rew.stock_remaining <= 0;
              const affordable = pointsBalance >= rew.cost;
              return (
                <div key={rew.id} className="rounded-2xl border border-slate-200 p-4 space-y-2 bg-white flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-2xl">{rew.emoji || '🎁'}</span>
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 font-bold text-slate-700">
                        {rew.cost.toLocaleString()} pts
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900">{rew.name}</h3>
                    {rew.description && <p className="text-slate-600">{rew.description}</p>}
                    {rew.stock_remaining !== null && rew.stock_remaining !== undefined && (
                      <p className="text-[11px] text-slate-500">Stock remaining: {rew.stock_remaining}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={claimed || outOfStock || !affordable || !rew.available || claiming}
                    onClick={() => setConfirmReward(rew)}
                    className="mt-3 w-full py-2 rounded-xl bg-slate-900 text-white font-semibold hover:bg-slate-800 disabled:opacity-45"
                  >
                    {claimed
                      ? 'Already Claimed'
                      : outOfStock
                      ? 'Out of Stock'
                      : !affordable
                      ? `Need ${(rew.cost - pointsBalance).toLocaleString()} more pts`
                      : 'Claim Reward'}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {confirmReward && (
          <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <p className="font-bold text-blue-950">Confirm Reward Claim</p>
              <p className="text-blue-800">
                Spend {confirmReward.cost.toLocaleString()} pts on <strong>{confirmReward.name}</strong>? Your XP and level stay unchanged.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmReward(null)}
                className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={claiming}
                onClick={async () => {
                  const id = confirmReward.id;
                  setConfirmReward(null);
                  await onClaimReward(id);
                }}
                className="px-3.5 py-1.5 rounded-xl bg-blue-600 text-white font-semibold hover:bg-blue-700"
              >
                Confirm Claim
              </button>
            </div>
          </div>
        )}
      </SectionCard>

      {/* Privacy & Wellbeing */}
      {privacy && (
        <SectionCard
          title="Privacy & Wellbeing Preferences"
          subtitle="Control leaderboard visibility, rank display, and celebration notifications"
          icon={<Shield size={18} />}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {(
              [
                ['leaderboard_opt_in', 'Participate in leaderboards', 'Uncheck to opt out of all company, department, and team leaderboards.'],
                ['anonymous_display', 'Anonymous leaderboard display', 'Show as "Twin Explorer" to colleagues while keeping your own rank visible.'],
                ['hide_my_rank', 'Hide my rank on Overview', 'Keep focus on personal growth without displaying rank numbers.'],
                ['mute_celebrations', 'Mute celebration banners', 'Disable level-up and achievement celebration popups.'],
                ['weekly_summary_enabled', 'Weekly progress summary', 'Receive a calm weekly digest of skills, learning, and milestones.'],
              ] as const
            ).map(([key, label, desc]) => (
              <label
                key={key}
                className="flex items-start gap-3 rounded-xl border border-slate-200 p-3 bg-white cursor-pointer"
              >
                <input
                  type="checkbox"
                  disabled={savingPrivacy}
                  checked={Boolean(privacy[key])}
                  onChange={(e) => void onUpdatePrivacy({ [key]: e.target.checked })}
                  className="mt-0.5"
                />
                <div>
                  <p className="font-bold text-slate-900">{label}</p>
                  <p className="text-slate-500 mt-0.5">{desc}</p>
                </div>
              </label>
            ))}
          </div>
        </SectionCard>
      )}
    </div>
  );
};
