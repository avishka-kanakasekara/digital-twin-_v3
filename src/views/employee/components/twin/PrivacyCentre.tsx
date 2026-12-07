import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Eye, Loader2, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react';
import {
  twinAPI,
  type FieldVisibility,
  type PrivacyFieldKey,
  type PrivacySettingsMap,
} from '../../../../lib/api/twin';
import { usePrivacy } from '../../../../hooks/twin';
import { useToast } from '../../../../components/ui/Toast';
import { SectionCard } from '../../../../components/ui/SectionCard';
import { ErrorState } from '../../../../components/ui/ErrorState';

interface PrivacyCentreProps {
  employeeId: string;
}

const FIELD_META: Array<{ key: PrivacyFieldKey; label: string; description: string }> = [
  { key: 'phone', label: 'Phone Number', description: 'Direct contact number' },
  { key: 'location', label: 'Location', description: 'City / office hub' },
  { key: 'biography', label: 'Biography & Availability', description: 'Narrative bio and availability status' },
  { key: 'education', label: 'Education', description: 'Degrees and academic history' },
  { key: 'languages', label: 'Languages', description: 'Spoken and working languages' },
  { key: 'skills', label: 'Skill DNA', description: 'Skills, proficiency, and evidence' },
  { key: 'projects', label: 'Projects', description: 'Project history and task progress' },
  { key: 'knowledge_sources', label: 'Knowledge Documents', description: 'Uploaded CVs and files' },
  { key: 'career_goals', label: 'Career Goals', description: 'Target role and roadmap' },
  { key: 'learning_plans', label: 'Learning Plans', description: 'Active courses and assessments' },
  { key: 'peer_recommendations', label: 'Peer Recommendations', description: 'Endorsements and ratings' },
  { key: 'analytics', label: 'Personal Analytics', description: 'Productivity & XP trend charts' },
];

export const PrivacyCentre: React.FC<PrivacyCentreProps> = ({ employeeId }) => {
  const toast = useToast();
  const { privacyQuery, updatePrivacy, requestDeletion } = usePrivacy(employeeId);
  const [deleteReason, setDeleteReason] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [exporting, setExporting] = useState(false);

  const managerPreviewQuery = useQuery({
    queryKey: ['twin', employeeId, 'manager-preview'],
    queryFn: () => twinAPI.getBundle(employeeId, 'manager'),
    enabled: Boolean(employeeId),
  });

  if (privacyQuery.isLoading) {
    return <div className="h-48 rounded-2xl bg-slate-200/70 animate-pulse" aria-busy="true" />;
  }

  if (privacyQuery.isError) {
    return (
      <ErrorState
        title="Could not load privacy settings"
        message={privacyQuery.error instanceof Error ? privacyQuery.error.message : 'Request failed.'}
        onRetry={() => privacyQuery.refetch()}
      />
    );
  }

  const settings = (privacyQuery.data?.settings ?? {}) as Partial<PrivacySettingsMap>;

  const handleVisibilityChange = async (key: PrivacyFieldKey, value: FieldVisibility) => {
    try {
      await updatePrivacy.mutateAsync({ [key]: value });
      managerPreviewQuery.refetch();
      toast.success('Privacy updated', `${key.replace('_', ' ')} visibility set to ${value}.`);
    } catch (err) {
      toast.error('Failed to update privacy', err instanceof Error ? err.message : 'Please try again.');
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const payload = await twinAPI.exportData(employeeId);
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `digital-twin-${employeeId}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Export ready', 'Downloaded your complete twin data as JSON.');
    } catch (err) {
      toast.error('Export failed', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setExporting(false);
    }
  };

  const handleDeleteRequest = async () => {
    try {
      const res = await requestDeletion.mutateAsync(deleteReason);
      setConfirmDelete(false);
      setDeleteReason('');
      toast.info('Deletion request logged', `Request ID: ${res.request_id}`);
    } catch (err) {
      toast.error('Request failed', err instanceof Error ? err.message : 'Please try again.');
    }
  };

  const previewBundle = managerPreviewQuery.data;

  return (
    <div className="space-y-5">
      <SectionCard
        title="Field Visibility Controls"
        subtitle="Control who can view each part of your Digital Twin (enforced on the backend)"
        icon={<ShieldCheck size={18} />}
      >
        <div className="divide-y divide-slate-100">
          {FIELD_META.map((field) => {
            const current = settings[field.key] ?? 'manager';
            return (
              <div
                key={field.key}
                className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <p className="font-bold text-slate-900">{field.label}</p>
                  <p className="text-slate-500">{field.description}</p>
                </div>
                <select
                  aria-label={`${field.label} visibility`}
                  value={current}
                  disabled={updatePrivacy.isPending}
                  onChange={(e) => handleVisibilityChange(field.key, e.target.value as FieldVisibility)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                >
                  <option value="private">Private (Only me)</option>
                  <option value="manager">Manager & me</option>
                  <option value="organization">Organization</option>
                </select>
              </div>
            );
          })}
        </div>
      </SectionCard>

      <SectionCard
        title="What Your Manager Can See (Live Preview)"
        subtitle="Simulated view from the backend when queried with viewer_role=manager"
        icon={<Eye size={18} />}
      >
        {managerPreviewQuery.isLoading ? (
          <div className="h-20 rounded-xl bg-slate-100 animate-pulse" />
        ) : previewBundle ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {[
              { label: 'Phone', val: previewBundle.profile.data?.phone || 'Hidden (Private)' },
              { label: 'Location', val: previewBundle.profile.data?.location || 'Hidden (Private)' },
              {
                label: 'Skills',
                val: previewBundle.skills_summary.data
                  ? `${previewBundle.skills_summary.data.total} skills visible`
                  : previewBundle.skills_summary.error || 'Hidden',
              },
              {
                label: 'Projects',
                val: previewBundle.projects_summary.data
                  ? `${previewBundle.projects_summary.data.total} projects visible`
                  : previewBundle.projects_summary.error || 'Hidden',
              },
              {
                label: 'Career Goals',
                val: previewBundle.career.data
                  ? previewBundle.career.data.target_role || 'No active goal'
                  : previewBundle.career.error || 'Hidden',
              },
              {
                label: 'Learning Plans',
                val: previewBundle.learning.data
                  ? `${previewBundle.learning.data.paths ?? 0} plan(s) visible`
                  : previewBundle.learning.error || 'Hidden',
              },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2"
              >
                <p className="text-[11px] font-semibold text-slate-500">{item.label}</p>
                <p className="font-bold text-slate-900 mt-0.5">{item.val}</p>
              </div>
            ))}
          </div>
        ) : null}
      </SectionCard>

      <SectionCard
        title="Data Portability & Deletion"
        subtitle="Export your complete twin record or submit a data deletion request"
        icon={<ShieldAlert size={18} />}
      >
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={exporting}
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50"
          >
            {exporting ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
            Export My Twin Data (JSON)
          </button>

          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100"
            >
              <Trash2 size={13} /> Request Data Deletion
            </button>
          ) : (
            <div className="w-full rounded-xl border border-red-200 bg-red-50/60 p-3 space-y-2">
              <input
                type="text"
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                placeholder="Reason for deletion request (optional)"
                className="w-full rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={requestDeletion.isPending}
                  onClick={handleDeleteRequest}
                  className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold"
                >
                  Confirm Deletion Request
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </SectionCard>
    </div>
  );
};
