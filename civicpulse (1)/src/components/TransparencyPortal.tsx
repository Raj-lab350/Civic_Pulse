import { ArrowLeft, BarChart3, CheckCircle2, Clock, FileText, MapPin } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  computeTransparencyMetrics,
  type PublicComplaintRecord,
} from '../shared/civicLogic';
import { CityMap } from './CityMap';

interface TransparencyPortalProps {
  publicComplaints: PublicComplaintRecord[];
  onBack: () => void;
  onOpenAuth: () => void;
  isSignedIn: boolean;
}

export function TransparencyPortal({
  publicComplaints,
  onBack,
  onOpenAuth,
  isSignedIn,
}: TransparencyPortalProps) {
  const metrics = computeTransparencyMetrics(publicComplaints);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-[#081226] text-white border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 sm:gap-4">
          <div className="min-w-0 flex items-center gap-2.5 sm:gap-4">
            <button
              type="button"
              onClick={onBack}
              className="shrink-0 inline-flex items-center gap-1.5 text-sm text-slate-300 hover:text-white whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            <span className="text-sm sm:text-lg font-bold tracking-tight font-display truncate">
              <span className="hidden sm:inline">CivicPulse </span>Public Transparency
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenAuth}
            className="shrink-0 px-3 sm:px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-semibold whitespace-nowrap"
          >
            {isSignedIn ? 'My Dashboard' : 'Sign In to Report'}
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Bhopal Public Civic Performance
          </h1>
          <p className="text-sm text-slate-600">
            Live aggregates computed strictly from sanitized database projections. Personal contact details and private
            photographs are never published.
          </p>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-5 rounded-xl bg-white border border-slate-200">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Total Complaints Received</span>
              <FileText className="w-4 h-4 text-blue-600" />
            </div>
            <p className="text-3xl font-bold font-mono tabular-nums text-slate-900 mt-2">
              {metrics.totalComplaints}
            </p>
          </div>
          <div className="p-5 rounded-xl bg-white border border-slate-200">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Resolved Complaints</span>
              <CheckCircle2 className="w-4 h-4 text-teal-600" />
            </div>
            <p className="text-3xl font-bold font-mono tabular-nums text-teal-700 mt-2">
              {metrics.resolvedComplaints}
            </p>
            <p className="text-xs text-slate-500 mt-1 tabular-nums">{metrics.resolutionRatePercent}% closure rate</p>
          </div>
          <div className="p-5 rounded-xl bg-white border border-slate-200">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Pending Complaints</span>
              <Clock className="w-4 h-4 text-amber-600" />
            </div>
            <p className="text-3xl font-bold font-mono tabular-nums text-amber-700 mt-2">
              {metrics.pendingComplaints}
            </p>
          </div>
          <div className="p-5 rounded-xl bg-white border border-slate-200">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Average Resolution Time</span>
              <BarChart3 className="w-4 h-4 text-slate-600" />
            </div>
            <p className="text-3xl font-bold font-mono tabular-nums text-slate-900 mt-2">
              {metrics.averageResolutionHours !== null ? `${metrics.averageResolutionHours}h` : '—'}
            </p>
          </div>
        </div>

        {/* Charts */}
        {metrics.totalComplaints === 0 ? (
          <div className="p-10 rounded-xl bg-white border border-slate-200 text-center space-y-2">
            <p className="text-base font-semibold text-slate-900">No public complaints logged yet</p>
            <p className="text-sm text-slate-600">
              Charts and department metrics will populate automatically as citizens submit issues or an administrator
              seeds the demonstration dataset.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-6 rounded-xl bg-white border border-slate-200 space-y-4">
              <h2 className="text-base font-bold text-slate-900">Complaints by Issue Category</h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={metrics.byCategory} margin={{ top: 8, right: 12, left: 0, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} interval={0} angle={-15} textAnchor="end" />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                    <Tooltip />
                    <Bar dataKey="total" name="Total" fill="#2563eb" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="resolved" name="Resolved" fill="#0d9488" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="p-6 rounded-xl bg-white border border-slate-200 space-y-4">
              <h2 className="text-base font-bold text-slate-900">Department Resolution Performance</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="py-2 pr-3 font-medium">Department</th>
                      <th className="py-2 px-3 font-medium text-right">Total</th>
                      <th className="py-2 px-3 font-medium text-right">Resolved</th>
                      <th className="py-2 pl-3 font-medium text-right">Avg Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {metrics.byDepartment.map((dept) => (
                      <tr key={dept.departmentId}>
                        <td className="py-2.5 pr-3 font-medium text-slate-800">{dept.name}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{dept.total}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-teal-700">
                          {dept.resolved}
                        </td>
                        <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-slate-600">
                          {dept.avgHours !== null ? `${dept.avgHours}h` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Public Bhopal Map */}
        <section className="p-6 rounded-xl bg-white border border-slate-200 space-y-4">
          <div className="flex items-center gap-2">
            <MapPin className="w-5 h-5 text-blue-600" />
            <h2 className="text-lg font-bold text-slate-900">Bhopal Public Complaint Map</h2>
          </div>
          <CityMap mode="view" complaints={publicComplaints} heightClass="h-[460px]" />
        </section>
      </main>
    </div>
  );
}
