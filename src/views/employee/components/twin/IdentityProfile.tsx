import React, { useEffect, useState } from 'react';
import { Edit3, Eye, EyeOff, Loader2, Save, ShieldCheck, Users, X } from 'lucide-react';
import type { Employee } from '../../../../lib/api/employee';
import type { FieldVisibility, PrivacyFieldKey, PrivacySettingsMap } from '../../../../lib/api/twin';
import { usePrivacy, useUpdateProfile } from '../../../../hooks/twin';
import { useToast } from '../../../../components/ui/Toast';
import { SectionCard } from '../../../../components/ui/SectionCard';

interface IdentityProfileProps {
  profile: Employee;
  twinHealth: number;
  level?: number;
  xp?: number;
  streakDays?: number;
}

const VISIBILITY_OPTIONS: Array<{ value: FieldVisibility; label: string; icon: React.ReactNode }> = [
  { value: 'private', label: 'Private', icon: <EyeOff size={12} /> },
  { value: 'manager', label: 'Manager', icon: <Eye size={12} /> },
  { value: 'organization', label: 'Org', icon: <Users size={12} /> },
];

export const IdentityProfile: React.FC<IdentityProfileProps> = ({
  profile,
  twinHealth,
  level = 1,
  xp = 0,
  streakDays = 0,
}) => {
  const toast = useToast();
  const updateProfile = useUpdateProfile(profile.id);
  const { privacyQuery, updatePrivacy } = usePrivacy(profile.id);

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    full_name: profile.full_name || '',
    headline: profile.headline || '',
    department: profile.department || '',
    role: profile.role || '',
    team: profile.team || '',
    location: profile.location || '',
    phone: profile.phone || '',
    biography: profile.biography || '',
    education: typeof profile.education === 'string' ? profile.education : '',
    languages: Array.isArray(profile.languages)
      ? profile.languages.join(', ')
      : typeof profile.languages === 'string'
        ? profile.languages
        : '',
    availability: profile.availability || 'Available',
  });

  useEffect(() => {
    setForm({
      full_name: profile.full_name || '',
      headline: profile.headline || '',
      department: profile.department || '',
      role: profile.role || '',
      team: profile.team || '',
      location: profile.location || '',
      phone: profile.phone || '',
      biography: profile.biography || '',
      education: typeof profile.education === 'string' ? profile.education : '',
      languages: Array.isArray(profile.languages)
        ? profile.languages.join(', ')
        : typeof profile.languages === 'string'
          ? profile.languages
          : '',
      availability: profile.availability || 'Available',
    });
  }, [profile]);

  const settings: Partial<PrivacySettingsMap> = privacyQuery.data?.settings ?? {};

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateProfile.mutateAsync({
        full_name: form.full_name.trim(),
        headline: form.headline.trim(),
        department: form.department.trim(),
        role: form.role.trim(),
        team: form.team.trim(),
        location: form.location.trim(),
        phone: form.phone.trim(),
        biography: form.biography.trim(),
        education: form.education.trim(),
        languages: form.languages
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        availability: form.availability,
      });
      setEditing(false);
      toast.success('Identity updated', 'Your twin profile and completeness score have refreshed.');
    } catch (err) {
      toast.error('Failed to save identity', err instanceof Error ? err.message : 'Please try again.');
    }
  };

  const toggleVisibility = async (field: PrivacyFieldKey, next: FieldVisibility) => {
    try {
      await updatePrivacy.mutateAsync({ [field]: next });
      toast.info(`Visibility updated`, `${field.replace('_', ' ')} is now visible to: ${next}`);
    } catch (err) {
      toast.error('Visibility update failed', err instanceof Error ? err.message : 'Please try again.');
    }
  };

  const completeness = Math.round(profile.profile_completeness || twinHealth || 0);

  return (
    <SectionCard
      title={profile.full_name || 'Employee Identity'}
      subtitle={profile.headline || `${profile.role || 'Role'} · ${profile.department || 'Department'}`}
      icon={
        <span className="text-xs font-extrabold">{profile.initials || 'DT'}</span>
      }
      action={
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold">
            Lv.{level} · {xp.toLocaleString()} XP · {streakDays}d streak
          </span>
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
          >
            {editing ? <X size={13} /> : <Edit3 size={13} />}
            {editing ? 'Cancel' : 'Edit Identity'}
          </button>
        </div>
      }
    >
      {/* Completeness Meter */}
      <div className="mb-4">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-600 mb-1">
          <span>Identity Completeness</span>
          <span>{completeness}%</span>
        </div>
        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
          <div
            className="h-full bg-blue-600 rounded-full transition-all duration-300"
            style={{ width: `${Math.min(100, completeness)}%` }}
          />
        </div>
      </div>

      {editing ? (
        <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <label className="block">
            <span className="text-xs font-semibold text-slate-600">Full Name</span>
            <input
              type="text"
              required
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-600">Headline</span>
            <input
              type="text"
              value={form.headline}
              onChange={(e) => setForm({ ...form, headline: e.target.value })}
              placeholder="e.g. Senior Cloud Platform Engineer"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-600">Role</span>
            <input
              type="text"
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-600">Team</span>
            <input
              type="text"
              value={form.team}
              onChange={(e) => setForm({ ...form, team: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-600">Location</span>
            <input
              type="text"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-600">Phone</span>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-600">Education</span>
            <input
              type="text"
              value={form.education}
              onChange={(e) => setForm({ ...form, education: e.target.value })}
              placeholder="e.g. B.Sc. Computer Science"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-600">Languages (comma-separated)</span>
            <input
              type="text"
              value={form.languages}
              onChange={(e) => setForm({ ...form, languages: e.target.value })}
              placeholder="English, Sinhala"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-600">Availability</span>
            <select
              value={form.availability}
              onChange={(e) => setForm({ ...form, availability: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white"
            >
              <option value="Available">Available for stretch projects</option>
              <option value="Focused">Focused on core sprint</option>
              <option value="Mentoring">Open to mentoring</option>
              <option value="Limited">Limited capacity</option>
            </select>
          </label>
          <label className="block sm:col-span-2">
            <span className="text-xs font-semibold text-slate-600">Biography</span>
            <textarea
              rows={3}
              value={form.biography}
              onChange={(e) => setForm({ ...form, biography: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </label>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-1">
            <button
              type="submit"
              disabled={updateProfile.isPending}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-60"
            >
              {updateProfile.isPending ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              Save Changes
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-3 text-xs">
          {profile.biography && (
            <p className="text-sm text-slate-700 leading-relaxed">{profile.biography}</p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {(
              [
                { key: 'location' as PrivacyFieldKey, label: 'Location', val: profile.location || 'Not set' },
                { key: 'phone' as PrivacyFieldKey, label: 'Phone', val: profile.phone || 'Not set' },
                { key: 'education' as PrivacyFieldKey, label: 'Education', val: form.education || 'Not set' },
                { key: 'languages' as PrivacyFieldKey, label: 'Languages', val: form.languages || 'Not set' },
                { key: 'biography' as PrivacyFieldKey, label: 'Availability', val: form.availability },
              ] as const
            ).map((item) => {
              const vis = settings[item.key] || 'manager';
              return (
                <div
                  key={item.label}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-slate-500">{item.label}</p>
                    <p className="text-xs font-semibold text-slate-900 truncate">{item.val}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0" title={`Visibility: ${vis}`}>
                    <ShieldCheck size={12} className="text-slate-400" />
                    <select
                      aria-label={`${item.label} visibility`}
                      value={vis}
                      disabled={updatePrivacy.isPending}
                      onChange={(e) => toggleVisibility(item.key, e.target.value as FieldVisibility)}
                      className="text-[11px] font-semibold text-slate-600 bg-white border border-slate-200 rounded-md px-1.5 py-0.5"
                    >
                      {VISIBILITY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </SectionCard>
  );
};
