import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  Loader2,
  MapPin,
  ShieldAlert,
  Upload,
  X,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  DEPARTMENTS,
  getDepartmentById,
  PRIORITY_LABELS,
  type ComplaintPriority,
  type FullComplaintRecord,
  type UserRole,
} from '../shared/civicLogic';
import {
  adminUpdateComplaint,
  citizenConfirmResolution,
  citizenDisputeResolution,
  fetchComplaintEvents,
  uploadComplaintPhoto,
  workerStartWork,
  workerSubmitCompletion,
  type ComplaintEventRecord,
  type WorkerRosterRecord,
} from '../services/civicService';
import { PriorityLabel, StatusLabel } from './StatusBadge';
import { useUiFeedback } from './ToastContext';

interface ComplaintDetailModalProps {
  complaint: FullComplaintRecord | null;
  onClose: () => void;
  viewerRole: UserRole;
  viewerUid: string;
  workers?: WorkerRosterRecord[];
}

export function ComplaintDetailModal({
  complaint,
  onClose,
  viewerRole,
  viewerUid,
  workers = [],
}: ComplaintDetailModalProps) {
  const { showToast, confirmAction } = useUiFeedback();
  const [events, setEvents] = useState<ComplaintEventRecord[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(false);

  // Admin state
  const [deptId, setDeptId] = useState('');
  const [workerId, setWorkerId] = useState('');
  const [priority, setPriority] = useState<ComplaintPriority>('medium');
  const [deadlineDays, setDeadlineDays] = useState('2');
  const [adminNotes, setAdminNotes] = useState('');
  const [rejectReason, setRejectReason] = useState('');

  // Worker state
  const [afterFile, setAfterFile] = useState<File | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState('');

  // Citizen dispute state
  const [disputeReason, setDisputeReason] = useState('');
  const [showDisputeBox, setShowDisputeBox] = useState(false);

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!complaint) return;
    setDeptId(complaint.departmentId);
    setWorkerId(complaint.assignedWorkerId);
    setPriority(complaint.priority);
    setAdminNotes(complaint.resolutionNotes || '');
    setDisputeReason('');
    setShowDisputeBox(false);
    setAfterFile(null);
    setResolutionNotes('');

    let active = true;
    setLoadingEvents(true);
    fetchComplaintEvents(complaint.complaintId)
      .then((list) => {
        if (active) setEvents(list);
      })
      .catch(() => {
        if (active) setEvents([]);
      })
      .finally(() => {
        if (active) setLoadingEvents(false);
      });

    return () => {
      active = false;
    };
  }, [complaint]);

  if (!complaint) return null;

  const dept = getDepartmentById(complaint.departmentId);

  const handleAdminAssignOrUpdate = async () => {
    setSaving(true);
    try {
      const workerObj = workers.find((w) => w.uid === workerId);
      const days = Math.max(1, Number(deadlineDays) || 2);
      await adminUpdateComplaint({
        complaint,
        adminUid: viewerUid,
        departmentId: deptId,
        assignedWorkerId: workerId,
        assignedWorkerName: workerObj?.displayName,
        priority,
        targetResolutionAtMs: Date.now() + days * 24 * 60 * 60 * 1000,
      });
      showToast('Complaint assignment & priority updated', 'success');
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAdminApproveResolution = async () => {
    const ok = await confirmAction({
      title: 'Approve Proof & Mark Resolved',
      message: 'Confirm that the uploaded after-resolution evidence meets municipal standards and notify the citizen.',
      confirmLabel: 'Mark Resolved',
    });
    if (!ok) return;
    setSaving(true);
    try {
      await adminUpdateComplaint({
        complaint,
        adminUid: viewerUid,
        status: 'resolved',
        resolutionNotes: adminNotes || complaint.resolutionNotes || 'Verified and approved by administrator.',
      });
      showToast('Complaint marked resolved', 'success');
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Approval failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAdminRejectSpam = async () => {
    if (rejectReason.trim().length < 5) {
      showToast('Please enter a clear rejection reason (min 5 characters)', 'warning');
      return;
    }
    const ok = await confirmAction({
      title: 'Reject Complaint',
      message: 'This records a permanent rejection reason in the audit log and closes the ticket.',
      confirmLabel: 'Reject Ticket',
      destructive: true,
    });
    if (!ok) return;
    setSaving(true);
    try {
      await adminUpdateComplaint({
        complaint,
        adminUid: viewerUid,
        status: 'rejected_spam',
        rejectionReason: rejectReason.trim(),
      });
      showToast('Complaint rejected with audit record', 'info');
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Rejection failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleWorkerStart = async () => {
    setSaving(true);
    try {
      await workerStartWork(complaint, viewerUid);
      showToast('Status updated to In Progress', 'success');
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to start work', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleWorkerComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!afterFile) {
      showToast('After-resolution photograph is required for proof-based closure', 'warning');
      return;
    }
    if (resolutionNotes.trim().length < 5) {
      showToast('Please enter brief resolution notes', 'warning');
      return;
    }
    setSaving(true);
    try {
      const uploaded = await uploadComplaintPhoto(viewerUid, complaint.complaintId, afterFile, 'resolutions');
      await workerSubmitCompletion({
        complaint,
        workerUid: viewerUid,
        afterImagePath: uploaded.path,
        afterImageUrl: uploaded.url,
        resolutionNotes: resolutionNotes.trim(),
      });
      showToast('Completion proof submitted for administrator review', 'success');
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to submit completion proof', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCitizenConfirm = async () => {
    setSaving(true);
    try {
      await citizenConfirmResolution(complaint, viewerUid);
      showToast('Thank you! Resolution verified by citizen.', 'success');
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Confirmation failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCitizenDispute = async () => {
    if (disputeReason.trim().length < 5) {
      showToast('Please describe why the issue persists (min 5 characters)', 'warning');
      return;
    }
    setSaving(true);
    try {
      await citizenDisputeResolution(complaint, viewerUid, disputeReason.trim());
      showToast('Complaint reopened for administrative review', 'warning');
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Dispute failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-modal-title"
      className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto"
    >
      <div className="w-full max-w-4xl bg-white rounded-2xl border border-slate-200 shadow-2xl my-4 overflow-hidden">
        <div className="bg-[#081226] text-white px-6 py-4 flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
              <span>{CATEGORY_LABELS[complaint.category]}</span>
              <span>·</span>
              <span>{dept.name}</span>
              {complaint.isDemo && (
                <>
                  <span>·</span>
                  <span className="text-amber-300 font-semibold">Demo Record</span>
                </>
              )}
            </div>
            <h2 id="detail-modal-title" className="text-lg font-bold text-white leading-snug">
              {complaint.title}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close complaint details"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[82vh] overflow-y-auto">
          {/* Top Metadata Strip */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div className="flex flex-wrap items-center gap-5">
              <StatusLabel status={complaint.status} />
              <PriorityLabel priority={complaint.priority} />
              <span className="text-xs font-mono tabular-nums text-slate-600">
                Score: {complaint.priorityScore}/100
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <MapPin className="w-3.5 h-3.5 text-blue-600" />
              <span>{complaint.location.ward}</span>
              <a
                href={`https://www.openstreetmap.org/?mlat=${Number(complaint.location.lat)}&mlon=${Number(complaint.location.lng)}#map=17/${Number(complaint.location.lat)}/${Number(complaint.location.lng)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-blue-600 hover:underline ml-2"
              >
                <span>Open Map</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          {/* Description & Location */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-4">
              <div>
                <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Description</h3>
                <p className="text-sm text-slate-800 mt-1 leading-relaxed">{complaint.description}</p>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                <div>
                  <p className="text-slate-500">Reported Address</p>
                  <p className="font-medium text-slate-900 mt-0.5">{complaint.location.address}</p>
                </div>
                <div>
                  <p className="text-slate-500">Assigned Field Officer</p>
                  <p className="font-medium text-slate-900 mt-0.5">
                    {complaint.assignedWorkerName || 'Unassigned'}
                  </p>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-500">Priority Scoring Rationale</h3>
                <ul className="mt-1 space-y-1 text-xs text-slate-600 list-disc pl-4">
                  {complaint.priorityReasons.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </div>

              {complaint.aiAnalysis && (
                <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 text-xs space-y-1">
                  <p className="font-semibold text-blue-950">Gemini Vision Assessment (Advisory)</p>
                  <p className="text-slate-700">{complaint.aiAnalysis.shortDescription}</p>
                  <p className="text-slate-600">
                    Recommended: {complaint.aiAnalysis.recommendedAction} (Confidence:{' '}
                    {Math.round(complaint.aiAnalysis.confidenceScore * 100)}%)
                  </p>
                </div>
              )}
            </div>

            {/* Before & After Photographs */}
            <div className="lg:col-span-5 space-y-4">
              <div>
                <h3 className="text-xs font-semibold text-slate-500 mb-1.5">Before Photograph</h3>
                {complaint.imageUrl ? (
                  <img
                    src={complaint.imageUrl}
                    alt="Reported civic problem before resolution"
                    referrerPolicy="no-referrer"
                    className="w-full h-44 object-cover rounded-xl border border-slate-200"
                  />
                ) : (
                  <div className="h-32 rounded-xl border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center text-xs text-slate-500">
                    No before photograph attached
                  </div>
                )}
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-500 mb-1.5">After-Resolution Proof</h3>
                {complaint.afterImageUrl ? (
                  <div className="space-y-1.5">
                    <img
                      src={complaint.afterImageUrl}
                      alt="Field worker after-resolution verification photograph"
                      referrerPolicy="no-referrer"
                      className="w-full h-44 object-cover rounded-xl border border-teal-300"
                    />
                    {complaint.resolutionNotes && (
                      <p className="text-xs text-slate-700 bg-teal-50 p-2 rounded-lg border border-teal-200">
                        Worker Notes: {complaint.resolutionNotes}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="h-28 rounded-xl border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center text-xs text-slate-500">
                    Resolution proof not yet uploaded
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Citizen Resolution Verification */}
          {viewerRole === 'citizen' &&
            complaint.citizenId === viewerUid &&
            complaint.status === 'resolved' && (
              <div className="p-4 rounded-xl bg-teal-50 border border-teal-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-teal-950">Verify Municipal Resolution</h3>
                    <p className="text-xs text-teal-800">
                      Current status: {complaint.citizenVerification}. Please confirm if the issue is fixed or reopen it.
                    </p>
                  </div>
                  {complaint.citizenVerification !== 'confirmed' && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCitizenConfirm}
                        disabled={saving}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Confirm Resolved
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowDisputeBox((v) => !v)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-rose-300 text-rose-700 hover:bg-rose-50 text-xs font-semibold"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Issue Persists (Dispute)
                      </button>
                    </div>
                  )}
                </div>

                {showDisputeBox && (
                  <div className="space-y-2 pt-2">
                    <textarea
                      rows={2}
                      value={disputeReason}
                      onChange={(e) => setDisputeReason(e.target.value)}
                      placeholder="Explain what remains unresolved on site..."
                      className="w-full px-3 py-2 text-xs rounded-lg border border-rose-300 bg-white"
                    />
                    <button
                      type="button"
                      onClick={handleCitizenDispute}
                      disabled={saving}
                      className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                    >
                      Reopen Complaint for Admin Review
                    </button>
                  </div>
                )}
              </div>
            )}

          {/* Field Worker Action Controls */}
          {viewerRole === 'worker' && complaint.assignedWorkerId === viewerUid && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
              <h3 className="text-sm font-bold text-slate-900">Field Execution Controls</h3>
              {complaint.status === 'assigned' && (
                <button
                  type="button"
                  onClick={handleWorkerStart}
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Clock className="w-4 h-4" />}
                  Start Field Work
                </button>
              )}

              {(complaint.status === 'assigned' || complaint.status === 'in_progress') && (
                <form onSubmit={handleWorkerComplete} className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Upload After-Resolution Proof Photo *
                    </label>
                    <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 cursor-pointer text-xs font-medium text-slate-700">
                      <Upload className="w-4 h-4 text-blue-600" />
                      <span>{afterFile ? afterFile.name : 'Choose JPEG/PNG/WebP proof photo'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => setAfterFile(e.target.files?.[0] || null)}
                        className="sr-only"
                      />
                    </label>
                  </div>
                  <div>
                    <label htmlFor="worker-notes" className="block text-xs font-medium text-slate-700 mb-1">
                      Resolution Notes *
                    </label>
                    <textarea
                      id="worker-notes"
                      rows={2}
                      required
                      value={resolutionNotes}
                      onChange={(e) => setResolutionNotes(e.target.value)}
                      placeholder="Describe repair materials used and completion status..."
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold"
                  >
                    {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                    Submit Completion for Admin Verification
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Municipal Administrator Controls */}
          {viewerRole === 'admin' && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
              <h3 className="text-sm font-bold text-slate-900">Administrator Triage &amp; Dispatch</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label htmlFor="adm-dept" className="block text-xs font-medium text-slate-700 mb-1">
                    Department
                  </label>
                  <select
                    id="adm-dept"
                    value={deptId}
                    onChange={(e) => setDeptId(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 bg-white"
                  >
                    {DEPARTMENTS.map((d) => (
                      <option key={d.departmentId} value={d.departmentId}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="adm-worker" className="block text-xs font-medium text-slate-700 mb-1">
                    Assign Field Worker
                  </label>
                  <select
                    id="adm-worker"
                    value={workerId}
                    onChange={(e) => setWorkerId(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="">Unassigned</option>
                    {workers
                      .filter((w) => w.active)
                      .map((w) => (
                        <option key={w.uid} value={w.uid}>
                          {w.displayName} ({getDepartmentById(w.departmentId).name.split(' ')[0]})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="adm-prio" className="block text-xs font-medium text-slate-700 mb-1">
                    Priority Override
                  </label>
                  <select
                    id="adm-prio"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as ComplaintPriority)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 bg-white"
                  >
                    {(['critical', 'high', 'medium', 'low'] as ComplaintPriority[]).map((p) => (
                      <option key={p} value={p}>
                        {PRIORITY_LABELS[p]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="adm-sla" className="block text-xs font-medium text-slate-700 mb-1">
                    SLA Target (Days)
                  </label>
                  <input
                    id="adm-sla"
                    type="number"
                    min={1}
                    max={30}
                    value={deadlineDays}
                    onChange={(e) => setDeadlineDays(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 bg-white"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleAdminAssignOrUpdate}
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                >
                  Save Assignment &amp; Priority
                </button>
                {complaint.status !== 'resolved' && complaint.status !== 'rejected_spam' && (
                  <button
                    type="button"
                    onClick={handleAdminApproveResolution}
                    disabled={saving}
                    className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
                  >
                    Approve Evidence &amp; Mark Resolved
                  </button>
                )}
              </div>

              {complaint.status !== 'rejected_spam' && (
                <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Reason for rejecting spam/invalid report..."
                    className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white"
                  />
                  <button
                    type="button"
                    onClick={handleAdminRejectSpam}
                    disabled={saving}
                    className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold whitespace-nowrap"
                  >
                    Reject Spam
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Immutable Audit History */}
          <div className="space-y-2.5 pt-2 border-t border-slate-200">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <History className="w-4 h-4 text-slate-500" />
              Immutable Complaint Audit Trail
            </h3>
            {loadingEvents ? (
              <p className="text-xs text-slate-500">Loading audit history...</p>
            ) : events.length === 0 ? (
              <p className="text-xs text-slate-500">No audit events recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {events.map((ev) => (
                  <div
                    key={ev.eventId}
                    className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <span className="font-semibold text-slate-900">{ev.eventType.replace(/_/g, ' ')}</span>
                      <span className="text-slate-500"> · by {ev.actorRole}</span>
                      <p className="text-slate-700 mt-0.5">{ev.notes}</p>
                    </div>
                    <span className="font-mono tabular-nums text-[11px] text-slate-500 shrink-0">
                      {new Date(ev.timestampMs).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
