import React, { useMemo, useState } from 'react';
import {
  Bell,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  Hammer,
  MapPin,
  Plus,
  User as UserIcon,
} from 'lucide-react';
import {
  BHOPAL_WARDS,
  CATEGORY_LABELS,
  getDepartmentById,
  type FullComplaintRecord,
  type PublicComplaintRecord,
} from '../shared/civicLogic';
import {
  markNotificationRead,
  updateUserProfile,
  type NotificationRecord,
  type UserProfileRecord,
} from '../services/civicService';
import { CityMap } from './CityMap';
import { ComplaintDetailModal } from './ComplaintDetailModal';
import { PriorityLabel, StatusLabel } from './StatusBadge';
import { useUiFeedback } from './ToastContext';

export type CitizenSection = 'overview' | 'complaints' | 'nearby' | 'notifications' | 'profile';

interface CitizenDashboardProps {
  profile: UserProfileRecord;
  section: CitizenSection;
  myComplaints: FullComplaintRecord[];
  publicComplaints: PublicComplaintRecord[];
  notifications: NotificationRecord[];
  onOpenReportModal: () => void;
  onProfileUpdated: (next: UserProfileRecord) => void;
}

export function CitizenDashboard({
  profile,
  section,
  myComplaints,
  publicComplaints,
  notifications,
  onOpenReportModal,
  onProfileUpdated,
}: CitizenDashboardProps) {
  const { showToast } = useUiFeedback();
  const [selectedComplaint, setSelectedComplaint] = useState<FullComplaintRecord | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Profile form state
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [preferredLanguage, setPreferredLanguage] = useState<'en' | 'hi'>(profile.preferredLanguage);
  const [phone, setPhone] = useState(profile.phone || '');
  const [ward, setWard] = useState(profile.ward || BHOPAL_WARDS[0].name);
  const [savingProfile, setSavingProfile] = useState(false);

  const stats = useMemo(() => {
    const total = myComplaints.length;
    const resolved = myComplaints.filter((c) => c.status === 'resolved').length;
    const inProgress = myComplaints.filter(
      (c) => c.status === 'in_progress' || c.status === 'assigned' || c.status === 'completion_requested'
    ).length;
    const pending = myComplaints.filter((c) => c.status === 'submitted' || c.status === 'disputed').length;
    return { total, resolved, inProgress, pending };
  }, [myComplaints]);

  const filteredComplaints = useMemo(() => {
    if (statusFilter === 'all') return myComplaints;
    return myComplaints.filter((c) => c.status === statusFilter);
  }, [myComplaints, statusFilter]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await updateUserProfile(profile.uid, {
        displayName,
        preferredLanguage,
        phone,
        ward,
      });
      onProfileUpdated({
        ...profile,
        displayName,
        preferredLanguage,
        phone,
        ward,
      });
      showToast('Profile preferences saved', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update profile', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Welcome Banner + Prominent Primary CTA */}
      <div className="p-6 rounded-2xl bg-[#081226] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs text-teal-300 font-medium">Bhopal Citizen Portal</p>
          <h1 className="text-2xl font-bold tracking-tight">Welcome back, {profile.displayName}</h1>
          <p className="text-sm text-slate-300">
            Track your active civic reports, inspect nearby issues, and verify municipal repairs.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenReportModal}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold transition-colors shrink-0 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>REPORT A PROBLEM</span>
        </button>
      </div>

      {/* KPI Row */}
      {(section === 'overview' || section === 'complaints') && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-white border border-slate-200">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Total Submitted</span>
              <FileText className="w-4 h-4 text-blue-600" />
            </div>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">{stats.total}</p>
          </div>
          <div className="p-4 rounded-xl bg-white border border-slate-200">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Pending Triage</span>
              <Clock className="w-4 h-4 text-amber-600" />
            </div>
            <p className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1.5">{stats.pending}</p>
          </div>
          <div className="p-4 rounded-xl bg-white border border-slate-200">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>In Progress</span>
              <Hammer className="w-4 h-4 text-indigo-600" />
            </div>
            <p className="text-2xl font-bold font-mono tabular-nums text-indigo-700 mt-1.5">{stats.inProgress}</p>
          </div>
          <div className="p-4 rounded-xl bg-white border border-slate-200">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Resolved</span>
              <CheckCircle2 className="w-4 h-4 text-teal-600" />
            </div>
            <p className="text-2xl font-bold font-mono tabular-nums text-teal-700 mt-1.5">{stats.resolved}</p>
          </div>
        </div>
      )}

      {/* Overview / My Complaints List */}
      {(section === 'overview' || section === 'complaints') && (
        <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-bold text-slate-900">
              {section === 'overview' ? 'Recent Complaint Activity' : 'Complaint History'}
            </h2>
            <select
              aria-label="Filter my complaints by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="text-xs px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
            >
              <option value="all">All Statuses</option>
              <option value="submitted">Submitted</option>
              <option value="assigned">Assigned</option>
              <option value="in_progress">In Progress</option>
              <option value="completion_requested">Pending Verification</option>
              <option value="resolved">Resolved</option>
              <option value="disputed">Disputed</option>
            </select>
          </div>

          {filteredComplaints.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm font-medium text-slate-800">No complaints found for this view</p>
              <p className="text-xs text-slate-500">
                Report a streetlight, pothole, garbage, or water pipeline issue in Bhopal to start tracking it live.
              </p>
              <button
                type="button"
                onClick={onOpenReportModal}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
              >
                Submit Your First Report
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredComplaints.map((c) => (
                <div
                  key={c.complaintId}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span>{CATEGORY_LABELS[c.category]}</span>
                      <span>·</span>
                      <span>{c.location.ward}</span>
                      <span>·</span>
                      <span className="font-mono tabular-nums">
                        {new Date(c.createdAtMs).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-slate-900 truncate">{c.title}</p>
                    <div className="flex flex-wrap items-center gap-4">
                      <StatusLabel status={c.status} />
                      <PriorityLabel priority={c.priority} />
                      <span className="text-xs text-slate-500">{getDepartmentById(c.departmentId).name}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedComplaint(c)}
                    className="px-3.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-800 shrink-0 self-start sm:self-center"
                  >
                    {c.status === 'resolved' && c.citizenVerification === 'pending'
                      ? 'Verify Resolution'
                      : 'View Details'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Nearby Civic Problems Map */}
      {(section === 'overview' || section === 'nearby') && (
        <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">Nearby Civic Issues Across Bhopal</h2>
          </div>
          <CityMap mode="view" complaints={publicComplaints} heightClass="h-[380px]" />
        </section>
      )}

      {/* Notification Center */}
      {section === 'notifications' && (
        <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">Notification Center</h2>
          </div>
          {notifications.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">You have no notifications yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {notifications.map((n) => (
                <div
                  key={n.notificationId}
                  className={`py-3.5 flex items-start justify-between gap-4 ${n.read ? 'opacity-70' : ''}`}
                >
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-slate-900">{n.title}</p>
                    <p className="text-xs text-slate-600">{n.message}</p>
                    <p className="text-[11px] font-mono tabular-nums text-slate-400">
                      {new Date(n.createdAtMs).toLocaleString()}
                    </p>
                  </div>
                  {!n.read && (
                    <button
                      type="button"
                      onClick={() => markNotificationRead(n.notificationId)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 text-xs text-slate-700 hover:bg-slate-50 shrink-0"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Mark Read
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* User Profile */}
      {section === 'profile' && (
        <section className="bg-white rounded-xl border border-slate-200 p-6 max-w-2xl space-y-4">
          <div className="flex items-center gap-2">
            <UserIcon className="w-4 h-4 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">Citizen Profile &amp; Preferences</h2>
          </div>
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="prof-name" className="block text-xs font-medium text-slate-700 mb-1">
                  Display Name
                </label>
                <input
                  id="prof-name"
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label htmlFor="prof-email" className="block text-xs font-medium text-slate-700 mb-1">
                  Verified Email
                </label>
                <input
                  id="prof-email"
                  type="email"
                  disabled
                  value={profile.email}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-slate-100 text-slate-500"
                />
              </div>
              <div>
                <label htmlFor="prof-lang" className="block text-xs font-medium text-slate-700 mb-1">
                  Preferred Language
                </label>
                <select
                  id="prof-lang"
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value as 'en' | 'hi')}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                >
                  <option value="en">English</option>
                  <option value="hi">Hindi (हिंदी)</option>
                </select>
              </div>
              <div>
                <label htmlFor="prof-ward" className="block text-xs font-medium text-slate-700 mb-1">
                  Home Bhopal Ward
                </label>
                <select
                  id="prof-ward"
                  value={ward}
                  onChange={(e) => setWard(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                >
                  {BHOPAL_WARDS.map((w) => (
                    <option key={w.id} value={w.name}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="prof-phone" className="block text-xs font-medium text-slate-700 mb-1">
                  Contact Number (Private)
                </label>
                <input
                  id="prof-phone"
                  type="tel"
                  maxLength={20}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Account Role</label>
                <p className="px-3 py-2 text-sm rounded-lg border border-slate-200 bg-slate-50 text-slate-700 capitalize">
                  {profile.role}
                </p>
              </div>
            </div>
            <button
              type="submit"
              disabled={savingProfile}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-60"
            >
              {savingProfile ? 'Saving...' : 'Save Profile'}
            </button>
          </form>
        </section>
      )}

      <ComplaintDetailModal
        complaint={selectedComplaint}
        onClose={() => setSelectedComplaint(null)}
        viewerRole="citizen"
        viewerUid={profile.uid}
      />
    </div>
  );
}
