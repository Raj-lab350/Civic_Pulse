import { useState } from 'react';
import { CheckCircle2, ExternalLink, Hammer, MapPin, Upload } from 'lucide-react';
import {
  CATEGORY_LABELS,
  getDepartmentById,
  isComplaintOverdue,
  type FullComplaintRecord,
} from '../shared/civicLogic';
import { type UserProfileRecord } from '../services/civicService';
import { ComplaintDetailModal } from './ComplaintDetailModal';
import { PriorityLabel, StatusLabel } from './StatusBadge';

interface WorkerDashboardProps {
  profile: UserProfileRecord;
  assignedComplaints: FullComplaintRecord[];
}

export function WorkerDashboard({ profile, assignedComplaints }: WorkerDashboardProps) {
  const [selectedComplaint, setSelectedComplaint] = useState<FullComplaintRecord | null>(null);

  const openTasks = assignedComplaints.filter(
    (c) => c.status !== 'resolved' && c.status !== 'rejected_spam'
  );
  const completedTasks = assignedComplaints.filter((c) => c.status === 'resolved');

  return (
    <div className="space-y-6">
      <div className="p-6 rounded-2xl bg-[#081226] text-white space-y-1">
        <p className="text-xs text-teal-300 font-medium">
          Field Operations · {getDepartmentById(profile.departmentId || 'general_municipal').name}
        </p>
        <h1 className="text-2xl font-bold tracking-tight">Field Worker Queue — {profile.displayName}</h1>
        <p className="text-sm text-slate-300">
          Inspect assigned tasks, navigate to Bhopal locations, and upload after-repair photo evidence for verification.
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl bg-white border border-slate-200">
          <p className="text-xs text-slate-500">Active Assigned Tasks</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-blue-700 mt-1">{openTasks.length}</p>
        </div>
        <div className="p-4 rounded-xl bg-white border border-slate-200">
          <p className="text-xs text-slate-500">Completed &amp; Verified</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-teal-700 mt-1">{completedTasks.length}</p>
        </div>
        <div className="p-4 rounded-xl bg-white border border-slate-200 col-span-2 sm:col-span-1">
          <p className="text-xs text-slate-500">Total Assigned History</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">{assignedComplaints.length}</p>
        </div>
      </div>

      {assignedComplaints.length === 0 ? (
        <div className="p-10 rounded-xl bg-white border border-slate-200 text-center space-y-2">
          <CheckCircle2 className="w-8 h-8 text-teal-600 mx-auto" />
          <p className="text-base font-semibold text-slate-900">No field tasks assigned yet</p>
          <p className="text-sm text-slate-500">
            Tasks dispatched to you by a Municipal Administrator will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {assignedComplaints.map((c) => (
            <article
              key={c.complaintId}
              className="p-5 rounded-xl bg-white border border-slate-200 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span>{CATEGORY_LABELS[c.category]}</span>
                  {isComplaintOverdue(c) && (
                    <span className="text-rose-700 font-semibold">Overdue SLA</span>
                  )}
                </div>
                <h2 className="text-base font-bold text-slate-900 leading-snug">{c.title}</h2>
                <div className="flex flex-wrap items-center gap-4">
                  <PriorityLabel priority={c.priority} />
                  <StatusLabel status={c.status} />
                </div>
                <p className="text-xs text-slate-600 line-clamp-2">{c.description}</p>
                <div className="flex items-start gap-2 text-xs text-slate-700 bg-slate-50 p-2.5 rounded-lg">
                  <MapPin className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{c.location.ward}</p>
                    <p className="text-slate-500 truncate">{c.location.address}</p>
                  </div>
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${Number(c.location.lat)},${Number(c.location.lng)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-blue-600 hover:underline font-medium shrink-0"
                  >
                    <span>Navigate</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                {c.imageUrl && (
                  <img
                    src={c.imageUrl}
                    alt="Before repair photo"
                    referrerPolicy="no-referrer"
                    className="w-full h-36 object-cover rounded-lg border border-slate-200"
                  />
                )}
              </div>

              <button
                type="button"
                onClick={() => setSelectedComplaint(c)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
              >
                {c.status === 'assigned' ? (
                  <>
                    <Hammer className="w-3.5 h-3.5" />
                    <span>Open Task &amp; Start Work</span>
                  </>
                ) : c.status === 'in_progress' ? (
                  <>
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Proof &amp; Submit Completion</span>
                  </>
                ) : (
                  <span>Inspect Task Details</span>
                )}
              </button>
            </article>
          ))}
        </div>
      )}

      <ComplaintDetailModal
        complaint={selectedComplaint}
        onClose={() => setSelectedComplaint(null)}
        viewerRole="worker"
        viewerUid={profile.uid}
      />
    </div>
  );
}
