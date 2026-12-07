import React, { useMemo, useState } from 'react';
import { BookOpen, Bot, Check, Loader2, Plus, Send, Sparkles, ThumbsDown } from 'lucide-react';
import { learningRecommendationAPI, type LearningCourse, type LearningPlan } from '../../../lib/api/learning';
import { useToast } from '../../../components/ui/Toast';
import { SectionCard } from '../../../components/ui/SectionCard';
import { EmptyState } from '../../../components/ui/EmptyState';

interface CatalogueFeedSectionProps {
  employeeId: string;
  courses: LearningCourse[];
  plans: LearningPlan[];
  feed?: {
    source: string;
    items: Array<{ id: string; title: string; skill: string; kind: string; summary: string; minutes: number }>;
  };
  onAddToPlan: (planId: string, courseId: string) => Promise<void>;
  onFeedFeedback: (resourceId: string, relevant: boolean) => Promise<void>;
  onGenerateFromAssistant: (gapRef: string, courseIds: string[]) => Promise<void>;
  onCreateCourse: (body: {
    course_title: string;
    provider: string;
    modality: string;
    duration_hours: number;
    cost_lkr: number;
    difficulty_level: string;
    is_mandatory: boolean;
    mandatory_for_role_ids: string[];
    strategic_priority_flag: boolean;
    has_assessment: boolean;
    skill_maps: Array<{ skill_name: string; level_delivered: number }>;
  }) => Promise<void>;
}

export const CatalogueFeedSection: React.FC<CatalogueFeedSectionProps> = ({
  employeeId,
  courses,
  plans,
  feed,
  onAddToPlan,
  onFeedFeedback,
  onGenerateFromAssistant,
  onCreateCourse,
}) => {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [modalityFilter, setModalityFilter] = useState('all');
  const [showCreate, setShowCreate] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSkill, setNewSkill] = useState('');

  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatReply, setChatReply] = useState<{
    answer: string;
    source: string;
    proposed_actions: Array<{ id: string; label: string; payload: { source_gap_reference: string; course_ids: string[] } }>;
  } | null>(null);

  const activePlan = plans.find((p) => p.plan_status === 'Active');

  const filtered = useMemo(() => {
    return courses.filter((c) => {
      if (modalityFilter !== 'all' && c.modality !== modalityFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const hit =
          c.course_title.toLowerCase().includes(q) ||
          c.skills.some((s) => s.skill_name.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [courses, search, modalityFilter]);

  const askAssistant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || chatLoading) return;
    setChatLoading(true);
    try {
      const res = await learningRecommendationAPI.askAssistant(employeeId, chatInput.trim());
      setChatReply(res);
      setChatInput('');
    } catch (err) {
      toast.error('Assistant unavailable', err instanceof Error ? err.message : '');
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Learning Assistant Chat */}
      <SectionCard
        title="Learning Assistant"
        subtitle="Grounded in your gaps and active plans — proposed plan additions require confirmation"
        icon={<Bot size={18} />}
      >
        <form onSubmit={askAssistant} className="flex gap-2 mb-3">
          <input
            type="text"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            placeholder="Ask which course closes your top gap fastest…"
            className="flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
          />
          <button
            type="submit"
            disabled={chatLoading || !chatInput.trim()}
            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
          >
            {chatLoading ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />}
            Ask
          </button>
        </form>
        {chatReply && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold uppercase text-slate-600">
                Source: {chatReply.source}
              </span>
            </div>
            <p className="text-slate-800 leading-relaxed">{chatReply.answer}</p>
            {chatReply.proposed_actions.map((act) => (
              <button
                key={act.id}
                type="button"
                onClick={() =>
                  onGenerateFromAssistant(act.payload.source_gap_reference, act.payload.course_ids)
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold"
              >
                <Check size={11} /> Confirm: {act.label}
              </button>
            ))}
          </div>
        )}
      </SectionCard>

      {/* AI-Curated Learning Feed */}
      <SectionCard
        title="Curated Learning Feed"
        subtitle={`Source: ${feed?.source || 'deterministic_fallback'} — mark items not relevant to refine future suggestions`}
        icon={<Sparkles size={18} />}
      >
        {(feed?.items ?? []).length === 0 ? (
          <EmptyState title="No feed items right now" description="All suggested resources were dismissed or completed." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {feed!.items.map((item) => (
              <div key={item.id} className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold text-[10px]">
                    {item.kind} · {item.minutes}m
                  </span>
                  <button
                    type="button"
                    onClick={() => onFeedFeedback(item.id, false)}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-red-600"
                  >
                    <ThumbsDown size={11} /> Not relevant
                  </button>
                </div>
                <p className="font-bold text-slate-900">{item.title}</p>
                <p className="text-slate-600">{item.summary}</p>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {/* Course Catalogue */}
      <SectionCard
        title={`Course Catalogue (${filtered.length})`}
        subtitle="Browse, filter, or add courses to your active learning plan"
        icon={<BookOpen size={18} />}
        action={
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title or skill…"
              className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
            />
            <select
              value={modalityFilter}
              onChange={(e) => setModalityFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
            >
              <option value="all">All modalities</option>
              <option value="Self-paced">Self-paced</option>
              <option value="Workshop">Workshop</option>
              <option value="Cohort">Cohort</option>
            </select>
            <button
              type="button"
              onClick={() => setShowCreate((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-xs font-semibold"
            >
              <Plus size={12} /> Add Course
            </button>
          </div>
        }
      >
        {showCreate && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (newTitle.trim().length < 3 || !newSkill.trim()) return;
              await onCreateCourse({
                course_title: newTitle.trim(),
                provider: 'Internal Academy',
                modality: 'Self-paced',
                duration_hours: 8,
                cost_lkr: 0,
                difficulty_level: 'Intermediate',
                is_mandatory: false,
                mandatory_for_role_ids: [],
                strategic_priority_flag: false,
                has_assessment: true,
                skill_maps: [{ skill_name: newSkill.trim(), level_delivered: 4 }],
              });
              setNewTitle('');
              setNewSkill('');
              setShowCreate(false);
            }}
            className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-3 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs"
          >
            <input
              type="text"
              required
              minLength={3}
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Course title"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
            />
            <input
              type="text"
              required
              value={newSkill}
              onChange={(e) => setNewSkill(e.target.value)}
              placeholder="Target skill (e.g. Kubernetes)"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
            />
            <button type="submit" className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold">
              Save Course
            </button>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.slice(0, 12).map((course) => (
            <div
              key={course.id}
              className="rounded-xl border border-slate-200 bg-white p-3.5 flex items-start justify-between gap-3 text-xs"
            >
              <div className="min-w-0">
                <p className="font-bold text-slate-900">{course.course_title}</p>
                <p className="text-slate-500 mt-0.5">
                  {course.duration_hours}h · {course.modality} · {course.difficulty_level}
                </p>
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {course.skills.map((s) => (
                    <span key={s.skill_name} className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px]">
                      {s.skill_name} (L{s.level_delivered})
                    </span>
                  ))}
                </div>
              </div>
              {activePlan && (
                <button
                  type="button"
                  onClick={() => onAddToPlan(activePlan.id, course.id)}
                  className="px-2.5 py-1 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 font-semibold shrink-0"
                >
                  + Add to Plan
                </button>
              )}
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  );
};
