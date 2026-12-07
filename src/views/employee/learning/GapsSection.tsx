import React, { useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, Loader2, Sparkles, Target } from 'lucide-react';
import type { LearningCourse, LearningSkillGap } from '../../../lib/api/learning';
import { SectionCard } from '../../../components/ui/SectionCard';
import { EmptyState } from '../../../components/ui/EmptyState';

interface GapsSectionProps {
  gaps: LearningSkillGap[];
  courses: LearningCourse[];
  initialSkillFilter?: string | null;
  busyGapRef: string | null;
  onGeneratePlan: (sourceGapReference: string, courseIds?: string[]) => Promise<void>;
}

export const GapsSection: React.FC<GapsSectionProps> = ({
  gaps,
  courses,
  initialSkillFilter,
  busyGapRef,
  onGeneratePlan,
}) => {
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [skillSearch, setSkillSearch] = useState<string>(initialSkillFilter || '');

  const filteredGaps = useMemo(() => {
    return gaps.filter((g) => {
      if (sourceFilter !== 'all' && g.source_type !== sourceFilter) return false;
      if (skillSearch.trim() && !g.skill.toLowerCase().includes(skillSearch.toLowerCase())) return false;
      return true;
    });
  }, [gaps, sourceFilter, skillSearch]);

  const sources = useMemo(
    () => Array.from(new Set(gaps.map((g) => g.source_type).filter(Boolean))),
    [gaps]
  );

  return (
    <SectionCard
      title={`Skill Gaps (${filteredGaps.length})`}
      subtitle="Unified from Personal Skills, Career Goal, Mandatory, and Strategic sources"
      icon={<Target size={18} />}
      action={
        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            value={skillSearch}
            onChange={(e) => setSkillSearch(e.target.value)}
            placeholder="Filter skill…"
            className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
          />
          <select
            aria-label="Filter by gap source"
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
          >
            <option value="all">All sources</option>
            {sources.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      }
    >
      {filteredGaps.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 size={28} className="text-emerald-600" />}
          title="No matching open skill gaps"
          description="All tracked skill requirements are currently met, or clear your filter above."
        />
      ) : (
        <div className="space-y-3">
          {filteredGaps.map((gap) => {
            const matching = courses.filter((c) =>
              c.skills.some((s) => s.skill_name.toLowerCase() === gap.skill.toLowerCase())
            );
            const busy = busyGapRef === gap.source_gap_reference;

            return (
              <div
                key={gap.source_gap_reference}
                className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5 text-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-slate-900">{gap.skill}</span>
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold text-[10px]">
                        {gap.source_type}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                          gap.priority_label === 'High'
                            ? 'bg-red-50 text-red-700'
                            : gap.priority_label === 'Medium'
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-blue-50 text-blue-700'
                        }`}
                      >
                        {gap.priority_label}
                      </span>
                      {gap.mandatory && (
                        <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 font-bold text-[10px]">
                          Mandatory
                        </span>
                      )}
                      {gap.strategic && (
                        <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold text-[10px]">
                          Strategic
                        </span>
                      )}
                    </div>
                    <p className="text-slate-600 mt-1">
                      Current {gap.display_current}/{gap.display_scale} → Required{' '}
                      {gap.display_required}/{gap.display_scale} · {gap.matching_courses} matching
                      course(s)
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={busy || Boolean(gap.learning_plan_id)}
                    onClick={() =>
                      onGeneratePlan(
                        gap.source_gap_reference,
                        matching.slice(0, 2).map((c) => c.id)
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-semibold hover:bg-emerald-700 disabled:opacity-55 shrink-0"
                  >
                    {busy ? <Loader2 size={12} className="animate-spin" /> : <BookOpen size={12} />}
                    {gap.learning_plan_id ? 'Plan Active' : 'Generate Plan'}
                  </button>
                </div>

                {matching.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-2">
                    {matching.slice(0, 3).map((course) => (
                      <span
                        key={course.id}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-slate-700"
                      >
                        <Sparkles size={11} className="text-emerald-600" />
                        {course.course_title} ({course.duration_hours}h · {course.modality})
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </SectionCard>
  );
};
