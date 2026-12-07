import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  Check,
  Database,
  FileText,
  Loader2,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { knowledgeAPI } from '../../../../lib/api';
import type { KnowledgeSource } from '../../../../lib/api/knowledge';
import { useKnowledge, useSkills } from '../../../../hooks/twin';
import { useToast } from '../../../../components/ui/Toast';
import { SectionCard } from '../../../../components/ui/SectionCard';
import { ErrorState } from '../../../../components/ui/ErrorState';
import { EmptyState } from '../../../../components/ui/EmptyState';

interface KnowledgeSourcesProps {
  employeeId: string;
}

export const KnowledgeSources: React.FC<KnowledgeSourcesProps> = ({ employeeId }) => {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const {
    sourcesQuery,
    certificationsQuery,
    invalidateAll,
    reprocessSource,
    deleteSource,
  } = useKnowledge(employeeId);
  const { skillsQuery, approveProposal, rejectProposal } = useSkills(employeeId);

  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [sourceType, setSourceType] = useState('cv');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const sources = (sourcesQuery.data ?? []) as KnowledgeSource[];
  const certifications = certificationsQuery.data ?? [];
  const pendingSkills = (skillsQuery.data ?? []).filter(
    (s) => !s.verified && (s.source || '').toLowerCase() === 'document'
  );

  const handleUpload = async (file: File) => {
    setUploading(true);
    setUploadError(null);
    try {
      const res = await knowledgeAPI.uploadSync(employeeId, file, sourceType);
      invalidateAll();
      toast.success(
        'Document processed (+25 XP)',
        `${file.name} extracted ${res.skills_extracted ?? 0} skill proposal(s) for review.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed';
      setUploadError(msg);
      toast.error('Document upload failed', msg);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleReprocess = async (src: KnowledgeSource) => {
    try {
      await reprocessSource.mutateAsync(src.id);
      toast.success('Reprocessed', `${src.name || src.filename} re-analyzed.`);
    } catch (err) {
      toast.error('Reprocess failed', err instanceof Error ? err.message : 'Please try again.');
    }
  };

  const handleDelete = async (src: KnowledgeSource) => {
    try {
      await deleteSource.mutateAsync(src.id);
      setConfirmDeleteId(null);
      toast.info('Source deleted', `${src.name || src.filename} and its metadata removed.`);
    } catch (err) {
      toast.error('Delete failed', err instanceof Error ? err.message : 'Please try again.');
    }
  };

  if (sourcesQuery.isLoading) {
    return (
      <div className="space-y-3" aria-busy="true">
        <div className="h-28 rounded-2xl bg-slate-200/70 animate-pulse" />
        <div className="h-44 rounded-2xl bg-slate-200/60 animate-pulse" />
      </div>
    );
  }

  if (sourcesQuery.isError) {
    return (
      <ErrorState
        title="Could not load knowledge sources"
        message={sourcesQuery.error instanceof Error ? sourcesQuery.error.message : 'Request failed.'}
        onRetry={() => sourcesQuery.refetch()}
      />
    );
  }

  return (
    <div className="space-y-5">
      <SectionCard
        title="Upload Knowledge Source"
        subtitle="Upload CVs, project briefs, or certificates (PDF, DOCX, TXT, MD)"
        icon={<Upload size={18} />}
      >
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Document type"
            value={sourceType}
            onChange={(e) => setSourceType(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
          >
            <option value="cv">CV / Resume</option>
            <option value="certificate">Certificate</option>
            <option value="project_brief">Project Brief</option>
            <option value="performance_review">Performance Review</option>
          </select>

          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.docx,.txt,.md"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleUpload(file);
            }}
          />

          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-60"
          >
            {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
            {uploading ? 'Processing document…' : 'Choose & Upload File'}
          </button>
        </div>
        {uploadError && (
          <div className="mt-3">
            <ErrorState compact message={uploadError} onRetry={() => fileRef.current?.click()} />
          </div>
        )}
      </SectionCard>

      {/* Extracted Skills Review Step */}
      {pendingSkills.length > 0 && (
        <SectionCard
          title={`Review Extracted Skills (${pendingSkills.length})`}
          subtitle="Approve AI-extracted skills to mark them verified on your Skill DNA"
          icon={<Sparkles size={18} />}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pendingSkills.map((sk) => (
              <div
                key={sk.id}
                className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 flex items-center justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-bold text-slate-900">{sk.name}</p>
                  <p className="text-xs text-slate-600">
                    {sk.category} · {sk.proficiency}/10 · {sk.ai_confidence ?? 70}% confidence
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      approveProposal
                        .mutateAsync({ proposalId: sk.id, proficiency: sk.proficiency })
                        .then(() => toast.success('Approved', `${sk.name} verified.`))
                        .catch((e) => toast.error('Approval failed', e instanceof Error ? e.message : ''))
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                  >
                    <Check size={12} /> Approve
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      rejectProposal
                        .mutateAsync(sk.id)
                        .then(() => toast.info('Rejected', `${sk.name} dismissed.`))
                        .catch((e) => toast.error('Reject failed', e instanceof Error ? e.message : ''))
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                  >
                    <X size={12} /> Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {/* Sources List */}
      <SectionCard
        title={`Connected Sources (${sources.length})`}
        subtitle="Freshness, extraction status, and retry/delete controls"
        icon={<Database size={18} />}
      >
        {sources.length === 0 ? (
          <EmptyState
            icon={<FileText size={28} />}
            title="No knowledge documents yet"
            description="Upload a CV or certificate above to populate your skills and boost Twin Health."
          />
        ) : (
          <div className="space-y-3">
            {sources.map((src) => {
              const failed = (src.status || '').toUpperCase() === 'FAILED';
              const confirming = confirmDeleteId === src.id;
              return (
                <div
                  key={src.id}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <FileText size={15} className="text-blue-600 shrink-0" />
                      <span className="text-sm font-bold text-slate-900 truncate">
                        {src.name || src.filename || 'Document'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          failed
                            ? 'bg-red-50 text-red-700 border border-red-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        {src.status || 'COMPLETED'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Type: {src.source_type || src.type || 'document'} · Skills:{' '}
                      {src.skills_extracted ?? 0} · Confidence: {src.confidence ?? 0}%
                      {src.last_synced ? ` · Synced ${new Date(src.last_synced).toLocaleDateString()}` : ''}
                    </p>
                    {failed && src.error_message && (
                      <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                        <AlertCircle size={12} /> {src.error_message}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={reprocessSource.isPending}
                      onClick={() => handleReprocess(src)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <RefreshCw size={12} /> {failed ? 'Retry' : 'Reprocess'}
                    </button>

                    {confirming ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDelete(src)}
                          className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 rounded-lg border border-slate-200 text-xs"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Delete ${src.name || src.filename}`}
                        onClick={() => setConfirmDeleteId(src.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>

      {/* Certifications */}
      <SectionCard
        title={`Certifications (${certifications.length})`}
        subtitle="Credentials recognized from uploaded documents and learning"
        icon={<Award size={18} />}
      >
        {certifications.length === 0 ? (
          <EmptyState
            title="No certifications recorded"
            description="Upload a certificate PDF above to extract and verify it."
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {certifications.map((cert: Record<string, unknown>, i) => (
              <div
                key={String(cert.id ?? i)}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs"
              >
                <p className="font-bold text-slate-900">{String(cert.name || cert.title || 'Certification')}</p>
                <p className="text-slate-500 mt-0.5">{String(cert.issuer || 'Verified')}</p>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
};
