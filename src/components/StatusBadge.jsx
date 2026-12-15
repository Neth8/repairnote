import React from 'react';
import { Clock, CheckCircle2, Wrench, PackageCheck, Archive, AlertTriangle } from 'lucide-react';

const CONFIG = {
  pending: {
    label: 'Pending Tech Accept',
    bg: 'bg-amber-100 text-amber-800 border-amber-200',
    icon: Clock,
  },
  accepted: {
    label: 'Accepted (Awaiting Handover)',
    bg: 'bg-blue-100 text-blue-800 border-blue-200',
    icon: CheckCircle2,
  },
  received_by_tech: {
    label: 'With Technician',
    bg: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    icon: Wrench,
  },
  repair_done: {
    label: 'Repair Done (Ready to Collect)',
    bg: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    icon: PackageCheck,
  },
  returned_closed: {
    label: 'Returned & Closed',
    bg: 'bg-slate-200 text-slate-800 border-slate-300',
    icon: Archive,
  },
};

export default function StatusBadge({ status, hasMissing }) {
  const cfg = CONFIG[status] || CONFIG.pending;
  const Icon = cfg.icon;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${cfg.bg}`}>
        <Icon className="w-3.5 h-3.5" />
        {cfg.label}
      </span>
      {hasMissing && (
        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-bold bg-red-600 text-white animate-pulse">
          <AlertTriangle className="w-3.5 h-3.5" />
          MISSING ITEMS
        </span>
      )}
    </div>
  );
}
