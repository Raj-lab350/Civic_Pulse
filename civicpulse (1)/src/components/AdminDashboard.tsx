import { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  BarChart3,
  BrainCircuit,
  CheckCircle2,
  Clock,
  Database,
  FileText,
  Hammer,
  Loader2,
  Search,
  Shield,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CATEGORY_LABELS,
  computeCityIntelligence,
  computeTransparencyMetrics,
  DEPARTMENTS,
  getDepartmentById,
  isComplaintOverdue,
  sanitizePublicProjection,
  type ComplaintPriority,
  type FullComplaintRecord,
  type UserRole,
} from '../shared/civicLogic';
import {
  adminProvisionUserRole,
  adminSetUserDisabled,
  callAiCityInsights,
  clearDemoComplaints,
  fetchAllUsersAdmin,
  fetchWorkersAdmin,
  seedDemoComplaints,
  type UserProfileRecord,
  type WorkerRosterRecord,
} from '../services/civicService';
import { CityMap } from './CityMap';
import { ComplaintDetailModal } from './ComplaintDetailModal';
import { PriorityLabel, StatusLabel } from './StatusBadge';
import { useUiFeedback } from './ToastContext';

export type AdminSection = 'command' | 'analytics' | 'intelligence' | 'team';

interface AdminDashboardProps {
  profile: UserProfileRecord;
  section: AdminSection;
  allComplaints: FullComplaintRecord[];
}

const PRIORITY_RANK: Record<ComplaintPriority, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

export function AdminDashboard({ profile, section, allComplaints }: AdminDashboardProps) {
  const { showToast, confirmAction } = useUiFeedback();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'newest' | 'priority'>('priority');
  const [selectedComplaint, setSelectedComplaint] = useState<FullComplaintRecord | null>(null);

  const [users, setUsers] = useState<UserProfileRecord[]>([]);
  const [workers, setWorkers] = useState<WorkerRosterRecord[]>([]);
  const [loadingTeam, setLoadingTeam] = useState(false);

  const [demoBusy, setDemoBusy] = useState(false);
  const [aiForecastLoading, setAiForecastLoading] = useState(false);
  const [aiForecast, setAiForecast] = useState<{
    executiveSummary: string;
    preventiveActions: string[];
    confidenceNote: string;
    sampleSize: number;
  } | null>(null);

  const loadTeam = async () => {
    setLoadingTeam(true);
    try {
      const [uList, wList] = await Promise.all([fetchAllUsersAdmin(), fetchWorkersAdmin()]);
      setUsers(uList);
      setWorkers(wList);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load team roster', 'error');
    } finally {
      setLoadingTeam(false);
    }
  };

  useEffect(() => {
    loadTeam();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const kpis = useMemo(() => {
    const total = allComplaints.length;
    const newCount = allComplaints.filter((c) => c.status === 'submitted').length;
    const pending = allComplaints.filter(
      (c) => c.status === 'submitted' || c.status === 'assigned' || c.status === 'disputed'
    ).length;
    const inProgress = allComplaints.filter(
      (c) => c.status === 'in_progress' || c.status === 'completion_requested'
    ).length;
    const resolved = allComplaints.filter((c) => c.status === 'resolved').length;
    const overdue = allComplaints.filter((c) => isComplaintOverdue(c)).length;
    const critical = allComplaints.filter(
      (c) => c.priority === 'critical' && c.status !== 'resolved' && c.status !== 'rejected_spam'
    ).length;
    return { total, newCount, pending, inProgress, resolved, overdue, critical };
  }, [allComplaints]);

  const publicProjections = useMemo(
    () => allComplaints.map((c) => sanitizePublicProjection(c)),
    [allComplaints]
  );
  const metrics = useMemo(() => computeTransparencyMetrics(publicProjections), [publicProjections]);
  const intelligence = useMemo(() => computeCityIntelligence(publicProjections), [publicProjections]);

  const monthlyTrends = useMemo(() => {
    const buckets = new Map<string, { month: string; submitted: number; resolved: number }>();
    for (const c of allComplaints) {
      const d = new Date(c.createdAtMs);
      const label = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
      const cur = buckets.get(label) ?? { month: label, submitted: 0, resolved: 0 };
      cur.submitted += 1;
      if (c.status === 'resolved') cur.resolved += 1;
      buckets.set(label, cur);
    }
    return Array.from(buckets.values());
  }, [allComplaints]);

  const filteredComplaints = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = allComplaints.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && c.priority !== priorityFilter) return false;
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.location.ward.toLowerCase().includes(q) ||
        c.citizenName.toLowerCase().includes(q) ||
        CATEGORY_LABELS[c.category].toLowerCase().includes(q)
      );
    });
    return list.sort((a, b) => {
      if (sortBy === 'priority') {
        const diff = PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
        if (diff !== 0) return diff;
      }
      return b.createdAtMs - a.createdAtMs;
    });
  }, [allComplaints, searchQuery, statusFilter, priorityFilter, sortBy]);

  const hasDemoRecords = useMemo(() => allComplaints.some((c) => c.isDemo), [allComplaints]);

  const handleSeedDemo = async () => {
    setDemoBusy(true);
    try {
      const created = await seedDemoComplaints(profile.uid);
      if (created === 0) {
        showToast('Demo records are already present', 'info');
      } else {
        showToast(`Seeded ${created} clearly labeled Bhopal demo records`, 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to seed demo data', 'error');
    } finally {
      setDemoBusy(false);
    }
  };

  const handleClearDemo = async () => {
    const ok = await confirmAction({
      title: 'Remove Demo Dataset',
      message: 'This deletes all records marked [DEMO] while keeping real citizen complaints untouched.',
      confirmLabel: 'Remove Demo Records',
      destructive: true,
    });
    if (!ok) return;
    setDemoBusy(true);
    try {
      const removed = await clearDemoComplaints();
      showToast(`Removed ${removed} demo records`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to remove demo data', 'error');
    } finally {
      setDemoBusy(false);
    }
  };

  const handleGenerateAiForecast = async () => {
    if (!intelligence.hasSufficientData) return;
    setAiForecastLoading(true);
    try {
      const res = await callAiCityInsights({
        sampleSize: intelligence.sampleSize,
        hotspots: intelligence.hotspots.map((h) => ({
          ward: h.ward,
          topCategoryLabel: h.topCategoryLabel,
          incidentCount: h.incidentCount,
          unresolvedCount: h.unresolvedCount,
        })),
        slowestDepartments: intelligence.slowestDepartments.map((d) => ({
          name: d.name,
          avgHours: d.avgHours,
          slaHours: d.slaHours,
          openCount: d.openCount,
        })),
      });
      setAiForecast(res);
      showToast('Advisory city intelligence updated', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Forecast failed', 'error');
    } finally {
      setAiForecastLoading(false);
    }
  };

  const handleRoleChange = async (user: UserProfileRecord, nextRole: UserRole, deptId?: string) => {
    const ok = await confirmAction({
      title: `Update Role for ${user.displayName}`,
      message: `Grant "${nextRole}" permissions to ${user.email}?`,
      confirmLabel: 'Update Role',
    });
    if (!ok) return;
    try {
      await adminProvisionUserRole({
        targetUid: user.uid,
        displayName: user.displayName,
        role: nextRole,
        departmentId: deptId || user.departmentId || 'general_municipal',
        actorUid: profile.uid,
      });
      showToast(`Updated ${user.displayName} to ${nextRole}`, 'success');
      await loadTeam();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Role update failed', 'error');
    }
  };

  const handleToggleDisabled = async (user: UserProfileRecord) => {
    if (user.uid === profile.uid) {
      showToast('You cannot disable your own active administrator account', 'warning');
      return;
    }
    const nextDisabled = !user.disabled;
    try {
      await adminSetUserDisabled(user.uid, nextDisabled);
      showToast(nextDisabled ? 'Account disabled' : 'Account reactivated', 'info');
      await loadTeam();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update account status', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Demo Dataset Controls */}
      <div className="p-6 rounded-2xl bg-[#081226] text-white flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs text-teal-300 font-medium">Municipal Command Center · Bhopal</p>
          <h1 className="text-2xl font-bold tracking-tight">City Operations &amp; Triage Console</h1>
          <p className="text-sm text-slate-300">
            Review AI triage assessments, dispatch field teams, verify resolution proofs, and monitor ward hotspots.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {!hasDemoRecords ? (
            <button
              type="button"
              onClick={handleSeedDemo}
              disabled={demoBusy}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-white disabled:opacity-60"
            >
              {demoBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Database className="w-3.5 h-3.5 text-teal-400" />}
              <span>Seed Hackathon Demo Data</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleClearDemo}
              disabled={demoBusy}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-950/70 hover:bg-rose-900 border border-rose-700/70 text-xs font-semibold text-rose-100 disabled:opacity-60"
            >
              {demoBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
              <span>Remove Demo Data</span>
            </button>
          )}
        </div>
      </div>

      {/* 7 KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {[
          { label: 'Total', value: kpis.total, icon: FileText, color: 'text-slate-900' },
          { label: 'New', value: kpis.newCount, icon: Clock, color: 'text-blue-700' },
          { label: 'Pending', value: kpis.pending, icon: Clock, color: 'text-amber-700' },
          { label: 'In Progress', value: kpis.inProgress, icon: Hammer, color: 'text-indigo-700' },
          { label: 'Resolved', value: kpis.resolved, icon: CheckCircle2, color: 'text-teal-700' },
          { label: 'Overdue', value: kpis.overdue, icon: AlertOctagon, color: 'text-rose-700' },
          { label: 'Critical', value: kpis.critical, icon: Shield, color: 'text-rose-700' },
        ].map((k) => {
          const Icon = k.icon;
          return (
            <div key={k.label} className="p-3.5 rounded-xl bg-white border border-slate-200">
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>{k.label}</span>
                <Icon className="w-3.5 h-3.5 text-slate-400" />
              </div>
              <p className={`text-2xl font-bold font-mono tabular-nums mt-1 ${k.color}`}>{k.value}</p>
            </div>
          );
        })}
      </div>

      {/* Command Center: Complaint Management Table */}
      {section === 'command' && (
        <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-bold text-slate-900">Complaint Management Queue</h2>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input
                  type="search"
                  aria-label="Search complaints"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search title, ward, citizen..."
                  className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 w-52"
                />
              </div>
              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
              >
                <option value="all">All Statuses</option>
                <option value="submitted">Submitted</option>
                <option value="assigned">Assigned</option>
                <option value="in_progress">In Progress</option>
                <option value="completion_requested">Pending Review</option>
                <option value="disputed">Disputed</option>
                <option value="resolved">Resolved</option>
                <option value="rejected_spam">Rejected</option>
              </select>
              <select
                aria-label="Filter by priority"
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
              >
                <option value="all">All Priorities</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
              <select
                aria-label="Sort complaints"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'newest' | 'priority')}
                className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
              >
                <option value="priority">Sort: Highest Priority</option>
                <option value="newest">Sort: Newest First</option>
              </select>
            </div>
          </div>

          {filteredComplaints.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-sm font-medium text-slate-800">No complaints match your filters</p>
              <p className="text-xs text-slate-500">
                Seed the optional demonstration dataset above or wait for live citizen reports.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 pr-3 font-medium">Complaint &amp; Ward</th>
                    <th className="py-2.5 px-3 font-medium">Category / Dept</th>
                    <th className="py-2.5 px-3 font-medium">Priority</th>
                    <th className="py-2.5 px-3 font-medium">Status</th>
                    <th className="py-2.5 px-3 font-medium">Worker</th>
                    <th className="py-2.5 pl-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredComplaints.map((c) => (
                    <tr key={c.complaintId} className="hover:bg-slate-50">
                      <td className="py-3 pr-3 max-w-xs">
                        <p className="font-semibold text-slate-900 truncate">{c.title}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {c.location.ward} · {c.citizenName}
                          {isComplaintOverdue(c) && (
                            <span className="text-rose-600 font-semibold"> · OVERDUE</span>
                          )}
                        </p>
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-medium text-slate-800">{CATEGORY_LABELS[c.category]}</p>
                        <p className="text-[11px] text-slate-500">{getDepartmentById(c.departmentId).name}</p>
                      </td>
                      <td className="py-3 px-3">
                        <PriorityLabel priority={c.priority} />
                        <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                          {c.priorityScore}/100
                        </p>
                      </td>
                      <td className="py-3 px-3">
                        <StatusLabel status={c.status} />
                      </td>
                      <td className="py-3 px-3 text-slate-700">{c.assignedWorkerName || 'Unassigned'}</td>
                      <td className="py-3 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedComplaint(c)}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium whitespace-nowrap"
                        >
                          Manage
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Analytics Tab */}
      {section === 'analytics' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-6 rounded-xl bg-white border border-slate-200 space-y-4">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-blue-600" />
              Complaints by Category (Pending vs Resolved)
            </h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={metrics.byCategory}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 10 }} interval={0} angle={-15} textAnchor="end" height={50} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="total" name="Total" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="resolved" name="Resolved" fill="#0d9488" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="p-6 rounded-xl bg-white border border-slate-200 space-y-4">
            <h2 className="text-base font-bold text-slate-900">Department Workload &amp; SLA</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={metrics.byDepartment}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-15} textAnchor="end" height={50} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="pending" name="Pending" fill="#d97706" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="resolved" name="Resolved" fill="#0d9488" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-2 p-6 rounded-xl bg-white border border-slate-200 space-y-4">
            <h2 className="text-base font-bold text-slate-900">Monthly Complaint &amp; Resolution Trend</h2>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlyTrends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="submitted" name="Submitted" stroke="#2563eb" fill="#dbeafe" />
                  <Area type="monotone" dataKey="resolved" name="Resolved" stroke="#0d9488" fill="#ccfbf1" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Predictive City Intelligence Tab */}
      {section === 'intelligence' && (
        <div className="space-y-6">
          <div className="p-6 rounded-xl bg-white border border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <BrainCircuit className="w-5 h-5 text-blue-600" />
                  Predictive City Intelligence (Advisory Projections)
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Historical records analyzed: <strong className="font-mono tabular-nums">{intelligence.sampleSize}</strong>{' '}
                  · Forecasts are statistical/AI suggestions, never confirmed facts.
                </p>
              </div>
              {intelligence.hasSufficientData && (
                <button
                  type="button"
                  onClick={handleGenerateAiForecast}
                  disabled={aiForecastLoading}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-60"
                >
                  {aiForecastLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  <span>Generate Gemini Advisory Forecast</span>
                </button>
              )}
            </div>

            {!intelligence.hasSufficientData ? (
              <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-900">Insufficient Historical Data for Predictions</p>
                <p className="text-xs text-slate-600 max-w-lg mx-auto">
                  At least {intelligence.minimumRequired} historical complaint records are required before generating
                  ward hotspot forecasts (currently {intelligence.sampleSize}). CivicPulse never fabricates predictive
                  insights without sufficient evidence.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="space-y-3">
                  <h3 className="text-sm font-bold text-slate-900">Recurring Ward Hotspots</h3>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {intelligence.hotspots.map((h) => (
                      <div key={h.ward} className="p-3 bg-white flex items-center justify-between text-xs">
                        <div>
                          <p className="font-semibold text-slate-900">{h.ward}</p>
                          <p className="text-slate-500">Top recurring issue: {h.topCategoryLabel}</p>
                        </div>
                        <div className="text-right font-mono tabular-nums">
                          <p className="font-bold text-slate-900">{h.incidentCount} reports</p>
                          <p className="text-amber-700">{h.unresolvedCount} open</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  <h3 className="text-sm font-bold text-slate-900">Preventive Maintenance Suggestions (Advisory)</h3>
                  <ul className="space-y-2 text-xs text-slate-700">
                    {intelligence.preventiveSuggestions.map((s) => (
                      <li key={s} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                        {s}
                      </li>
                    ))}
                  </ul>

                  {aiForecast && (
                    <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 space-y-2 text-xs">
                      <p className="font-bold text-blue-950">
                        Gemini Advisory Forecast (Based on {aiForecast.sampleSize} Historical Records)
                      </p>
                      <p className="text-slate-800 leading-relaxed">{aiForecast.executiveSummary}</p>
                      <ul className="list-disc pl-4 space-y-1 text-slate-700">
                        {aiForecast.preventiveActions.map((a) => (
                          <li key={a}>{a}</li>
                        ))}
                      </ul>
                      <p className="text-[11px] text-slate-500 pt-1">{aiForecast.confidenceNote}</p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="p-6 rounded-xl bg-white border border-slate-200 space-y-3">
            <h3 className="text-base font-bold text-slate-900">Complaint Spatial Distribution Map</h3>
            <CityMap mode="view" complaints={publicProjections} heightClass="h-[380px]" />
          </div>
        </div>
      )}

      {/* Team & Role Provisioning */}
      {section === 'team' && (
        <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-600" />
                User Role Provisioning &amp; Worker Performance
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Assign verified accounts to Field Worker or Administrator roles. Self-promotion by citizens is blocked
                server-side and by Firestore security rules.
              </p>
            </div>
            <button
              type="button"
              onClick={loadTeam}
              disabled={loadingTeam}
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium hover:bg-slate-50"
            >
              {loadingTeam ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-medium">User</th>
                  <th className="py-2 px-3 font-medium">Current Role</th>
                  <th className="py-2 px-3 font-medium">Assigned Tasks / Resolved</th>
                  <th className="py-2 px-3 font-medium">Change Role / Department</th>
                  <th className="py-2 pl-3 font-medium text-right">Access</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const assignedTasks = allComplaints.filter((c) => c.assignedWorkerId === u.uid);
                  const resolvedTasks = assignedTasks.filter((c) => c.status === 'resolved');
                  return (
                    <tr key={u.uid}>
                      <td className="py-3 pr-3">
                        <p className="font-semibold text-slate-900">{u.displayName}</p>
                        <p className="text-[11px] text-slate-500">{u.email}</p>
                      </td>
                      <td className="py-3 px-3 capitalize font-medium text-slate-800">{u.role}</td>
                      <td className="py-3 px-3 font-mono tabular-nums text-slate-600">
                        {assignedTasks.length} assigned · {resolvedTasks.length} resolved
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            aria-label={`Department for ${u.displayName}`}
                            defaultValue={u.departmentId || 'general_municipal'}
                            id={`dept-${u.uid}`}
                            className="px-2 py-1 rounded border border-slate-200 bg-white"
                          >
                            {DEPARTMENTS.map((d) => (
                              <option key={d.departmentId} value={d.departmentId}>
                                {d.name}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => {
                              const sel = document.getElementById(`dept-${u.uid}`) as HTMLSelectElement | null;
                              handleRoleChange(u, 'worker', sel?.value);
                            }}
                            className="px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white font-medium"
                          >
                            Set Worker
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRoleChange(u, 'admin')}
                            className="px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 text-white font-medium"
                          >
                            Set Admin
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRoleChange(u, 'citizen')}
                            className="px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-100 text-slate-700 font-medium"
                          >
                            Set Citizen
                          </button>
                        </div>
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleToggleDisabled(u)}
                          className={`px-2.5 py-1 rounded font-medium ${
                            u.disabled
                              ? 'bg-teal-600 text-white'
                              : 'border border-rose-200 text-rose-700 hover:bg-rose-50'
                          }`}
                        >
                          {u.disabled ? 'Enable' : 'Disable'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <ComplaintDetailModal
        complaint={selectedComplaint}
        onClose={() => setSelectedComplaint(null)}
        viewerRole="admin"
        viewerUid={profile.uid}
        workers={workers}
      />
    </div>
  );
}
