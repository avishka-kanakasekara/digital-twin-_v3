import React, { useState } from 'react';
import { Building2, Plus, Settings } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Modal } from './Modal';
import { useSettings, type Department } from '../context/SettingsContext';

interface QuickAddDepartmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: (departmentName: string, department?: Department) => void;
}

export const QuickAddDepartmentModal: React.FC<QuickAddDepartmentModalProps> = ({
  isOpen,
  onClose,
  onCreated,
}) => {
  const { departments, addDepartment } = useSettings();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [head, setHead] = useState('');
  const [memberCount, setMemberCount] = useState('');

  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || saving) return;

    setSaving(true);
    try {
      const existing = departments.find(
        (d) => d.name.toLowerCase() === trimmed.toLowerCase()
      );
      const created =
        existing ||
        (await addDepartment({
          name: trimmed,
          code: code.trim() || undefined,
          head: head.trim() || 'Department Head',
          memberCount: Number.parseInt(memberCount, 10) || 0,
        }));

      onCreated?.(trimmed, created);
      setName('');
      setCode('');
      setHead('');
      setMemberCount('');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Add Department / Section" maxWidthClass="max-w-md">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex items-start gap-2.5 p-3 rounded-xl bg-blue-50/70 border border-blue-200/80 text-xs text-blue-900">
          <Building2 size={15} className="text-blue-600 shrink-0 mt-0.5" />
          <span>
            New departments appear automatically across Dashboard, Workforce Intelligence, Scenario Simulator, and Role Architect dropdowns.
          </span>
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-bold text-slate-700">
            Department Name <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            required
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. AI Research & Governance"
            className="h-9.5 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-900 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-slate-700">Unit Code (Optional)</label>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={`OU-${String(departments.length + 1).padStart(3, '0')}`}
              className="h-9.5 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-900 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-slate-700">Headcount</label>
            <input
              type="number"
              min={0}
              value={memberCount}
              onChange={(e) => setMemberCount(e.target.value)}
              placeholder="0"
              className="h-9.5 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-900 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-bold text-slate-700">Department Head</label>
          <input
            type="text"
            value={head}
            onChange={(e) => setHead(e.target.value)}
            placeholder="e.g. Head of AI Research"
            className="h-9.5 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-900 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
          />
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => {
              onClose();
              navigate('/admin/settings?tab=departments');
            }}
            className="text-xs font-semibold text-slate-500 hover:text-blue-600 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Settings size={13} />
            <span>Manage All</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className="h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs disabled:opacity-50 cursor-pointer"
            >
              <Plus size={14} />
              <span>Add Department</span>
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
};
