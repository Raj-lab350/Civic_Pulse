import { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Loader2,
  Mic,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  computeTransparencyMetrics,
  PRIORITY_LABELS,
  type AiAnalysisResult,
  type PublicComplaintRecord,
} from '../shared/civicLogic';
import { callAiDemoAnalyze } from '../services/civicService';

interface LandingPageProps {
  publicComplaints: PublicComplaintRecord[];
  isSignedIn: boolean;
  onOpenAuth: () => void;
  onEnterWorkspace: () => void;
  onOpenTransparency: () => void;
}

const DEMO_SAMPLES = [
  {
    id: 'pothole' as const,
    title: 'MP Nagar Asphalt Pothole',
    ward: 'Ward 43 · MP Nagar Zone II',
    image: '/src/assets/images/sample_pothole_road_1797141475502.jpg',
    caption: 'Damaged road surface near commercial commuter lane.',
  },
  {
    id: 'garbage' as const,
    title: 'Arera Colony Overflowing Bins',
    ward: 'Ward 45 · Arera Colony E-4',
    image: '/src/assets/images/sample_garbage_point_1797141477257.jpg',
    caption: 'Uncollected municipal bins along residential street corner.',
  },
  {
    id: 'streetlight' as const,
    title: 'VIP Road Unlit Streetlight',
    ward: 'Ward 09 · Kohefiza',
    image: '/src/assets/images/sample_streetlight_repair_1797141475663.jpg',
    caption: 'Damaged luminaire housing along evening pedestrian avenue.',
  },
];

export function LandingPage({
  publicComplaints,
  isSignedIn,
  onOpenAuth,
  onEnterWorkspace,
  onOpenTransparency,
}: LandingPageProps) {
  const metrics = computeTransparencyMetrics(publicComplaints);

  const [selectedSample, setSelectedSample] = useState<'pothole' | 'garbage' | 'streetlight'>('pothole');
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoResult, setDemoResult] = useState<AiAnalysisResult | null>(null);
  const [demoNotice, setDemoNotice] = useState('');
  const [demoError, setDemoError] = useState('');

  const handleRunDemo = async () => {
    setDemoLoading(true);
    setDemoError('');
    setDemoResult(null);
    try {
      const res = await callAiDemoAnalyze(selectedSample);
      setDemoResult(res.analysis);
      setDemoNotice(res.advisoryNotice);
    } catch (err) {
      setDemoError(err instanceof Error ? err.message : 'Unable to reach AI analyzer.');
    } finally {
      setDemoLoading(false);
    }
  };

  const activeSampleObj = DEMO_SAMPLES.find((s) => s.id === selectedSample) ?? DEMO_SAMPLES[0];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 zones separated cleanly */}
      <header className="sticky top-0 z-40 bg-[#081226]/95 backdrop-blur-md border-b border-slate-800/80 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-xl font-extrabold tracking-tight text-white whitespace-nowrap shrink-0 font-display"
          >
            CivicPulse
          </a>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
            <a href="#how-it-works" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#capabilities" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Capabilities
            </a>
            <button
              type="button"
              onClick={onOpenTransparency}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Transparency
            </button>
            <a href="#live-demo" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Live Demo
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={isSignedIn ? onEnterWorkspace : onOpenAuth}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              {isSignedIn ? 'Open Workspace' : 'Sign In to Report'}
            </button>
          </div>
        </div>
      </header>

      {/* 1. Hero Section */}
      <section id="top" className="bg-[#081226] text-white border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="lg:col-span-6 flex flex-col justify-center space-y-6"
            >
              <p className="text-xs font-medium tracking-wide text-teal-300">
                Bhopal Municipal Smart City Platform · Madhya Pradesh
              </p>
              <h1
                className="font-display font-extrabold tracking-tight text-white leading-[1.1]"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', textWrap: 'balance' }}
              >
                Report a Problem. Track the Action. Improve Your City.
              </h1>
              <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
                CivicPulse connects Bhopal residents, municipal department administrators, and field engineers in one
                transparent workflow—from photo or Hindi voice intake to verified on-site repair proof.
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={isSignedIn ? onEnterWorkspace : onOpenAuth}
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm transition-colors whitespace-nowrap"
                >
                  <span>{isSignedIn ? 'Report a Problem' : 'Report a Problem Now'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onOpenTransparency}
                  className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl border border-slate-700 hover:border-slate-500 text-slate-200 hover:text-white font-medium text-sm transition-colors whitespace-nowrap"
                >
                  <Compass className="w-4 h-4 text-teal-400" />
                  <span>Explore Public City Map</span>
                </button>
              </div>
            </motion.div>

            <div className="lg:col-span-6 min-h-[280px] lg:min-h-[420px]">
              <div className="relative h-full w-full rounded-2xl overflow-hidden border border-slate-800 bg-slate-900">
                <img
                  src="/src/assets/images/hero_bhopal_smartcity_1797141477417.jpg"
                  alt="Bhopal Upper Lake waterfront promenade illuminated by smart city streetlights at twilight"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#081226]/80 via-transparent to-transparent" />
                <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-200">
                  <span>Bhojtal Civic Corridor · Bhopal</span>
                  <span>8 Municipal Departments Connected</span>
                </div>
              </div>
            </div>
          </div>

          {/* 4. Real Database Impact Statistics Strip (No Fabricated Metrics) */}
          <div className="mt-12 pt-8 border-t border-slate-800/90 grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <p className="text-xs text-slate-400">Live Reports Logged</p>
              <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-white mt-1">
                {metrics.totalComplaints}
              </p>
              <p className="text-xs text-slate-400 mt-1">Verified database count</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Verified Resolutions</p>
              <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-teal-400 mt-1">
                {metrics.resolvedComplaints}
              </p>
              <p className="text-xs text-slate-400 mt-1">With after-photo proof</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Active &amp; Pending</p>
              <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-blue-400 mt-1">
                {metrics.pendingComplaints}
              </p>
              <p className="text-xs text-slate-400 mt-1">Assigned or under triage</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Average Resolution Time</p>
              <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-white mt-1">
                {metrics.averageResolutionHours !== null ? `${metrics.averageResolutionHours}h` : '—'}
              </p>
              <p className="text-xs text-slate-400 mt-1">
                {metrics.averageResolutionHours !== null ? 'Calculated from closed cases' : 'Awaiting resolved cases'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Problem & Solution */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-5 space-y-4">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Closing the loop on urban infrastructure failures
            </h2>
            <p className="text-slate-600 leading-relaxed">
              Citizens often face fragmented helplines, unverified fixes, and zero visibility after filing a complaint.
              CivicPulse replaces manual routing with one accountable digital record shared across every stakeholder.
            </p>
          </div>
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              {
                title: 'Sanitation & Drainage',
                detail: 'Overflowing bins, uncollected waste, blocked stormwater drains, and sewage spills.',
              },
              {
                title: 'Roads & Traffic Safety',
                detail: 'Deep potholes, damaged pavements, malfunctioning signals, and missing signage.',
              },
              {
                title: 'Water & Streetlights',
                detail: 'Pressurized pipeline leaks, dark street poles, and public property damage.',
              },
              {
                title: 'Verified Accountability',
                detail: 'Every resolution requires an after-photograph, admin review, and citizen sign-off.',
              },
            ].map((item) => (
              <div key={item.title} className="p-5 rounded-xl bg-white border border-slate-200 space-y-1.5">
                <h3 className="text-sm font-semibold text-slate-900">{item.title}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{item.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. How It Works */}
      <section id="how-it-works" className="bg-white border-y border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="max-w-2xl mb-10">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Four-stage municipal resolution lifecycle
            </h2>
            <p className="text-slate-600 mt-2">
              Every action is logged in an immutable audit trail with clear ownership at every handoff.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              {
                step: '01. Citizen Intake',
                desc: 'Upload a street photo or speak in Hindi or English, pin the Bhopal ward on the map, and review duplicate matches.',
              },
              {
                step: '02. AI Triage & Scoring',
                desc: 'Gemini Vision suggests category and severity while our transparent scoring engine routes to the right department.',
              },
              {
                step: '03. Field Execution',
                desc: 'Municipal administrators dispatch field workers who update progress and upload after-repair photo evidence.',
              },
              {
                step: '04. Citizen Verification',
                desc: 'After administrative verification, citizens confirm the fix or reopen the ticket if the issue persists.',
              },
            ].map((item) => (
              <div key={item.step} className="p-6 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <h3 className="text-base font-bold text-slate-900">{item.step}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Feature Showcase */}
      <section id="capabilities" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="max-w-2xl mb-10">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Built for citizens, dispatchers, and field engineers
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="md:col-span-2 p-6 rounded-xl bg-white border border-slate-200 space-y-3">
            <Camera className="w-5 h-5 text-blue-600" />
            <h3 className="text-lg font-bold text-slate-900">Gemini Vision Issue Recognition</h3>
            <p className="text-sm text-slate-600 leading-relaxed max-w-2xl">
              Uploaded street photographs are inspected server-side to suggest the civic category, visible severity,
              recommended municipal department, and actionable repair steps—always editable by the citizen before filing.
            </p>
          </div>
          <div className="p-6 rounded-xl bg-white border border-slate-200 space-y-3">
            <Mic className="w-5 h-5 text-teal-600" />
            <h3 className="text-lg font-bold text-slate-900">Hindi &amp; English Voice Intake</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Citizens can dictate complaints in Hindi or English and convert speech into structured complaint drafts.
            </p>
          </div>
          <div className="p-6 rounded-xl bg-white border border-slate-200 space-y-3">
            <ShieldCheck className="w-5 h-5 text-blue-600" />
            <h3 className="text-lg font-bold text-slate-900">Explainable Priority Engine</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Transparent 0–100 scoring factors in safety risk, location context, and age—with administrator override control.
            </p>
          </div>
          <div className="p-6 rounded-xl bg-white border border-slate-200 space-y-3">
            <ClipboardCheck className="w-5 h-5 text-teal-600" />
            <h3 className="text-lg font-bold text-slate-900">Proof-Based Closure</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Workers cannot close tickets without uploading after-repair photographs for administrative and citizen review.
            </p>
          </div>
          <div className="p-6 rounded-xl bg-white border border-slate-200 space-y-3">
            <TrendingUp className="w-5 h-5 text-blue-600" />
            <h3 className="text-lg font-bold text-slate-900">Predictive City Intelligence</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Identifies ward hotspots and recurring infrastructure risks directly from historical database records.
            </p>
          </div>
        </div>
      </section>

      {/* 6. Interactive Live AI Demo Section */}
      <section id="live-demo" className="bg-[#081226] text-white border-y border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="max-w-2xl mb-8">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Interactive AI Triage Demo
            </h2>
            <p className="text-slate-300 mt-2 text-sm sm:text-base">
              Select a Bhopal field photograph below to run live server-side Gemini Vision classification and department
              routing.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-6 space-y-4">
              <div className="grid grid-cols-3 gap-3">
                {DEMO_SAMPLES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setSelectedSample(s.id);
                      setDemoResult(null);
                      setDemoError('');
                    }}
                    className={`text-left p-2.5 rounded-xl border transition-colors ${
                      selectedSample === s.id
                        ? 'border-blue-500 bg-slate-900'
                        : 'border-slate-800 bg-slate-900/50 hover:border-slate-700'
                    }`}
                  >
                    <img
                      src={s.image}
                      alt={s.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-20 object-cover rounded-lg mb-2"
                    />
                    <p className="text-xs font-semibold text-white truncate">{s.title}</p>
                    <p className="text-[11px] text-slate-400 truncate">{s.ward}</p>
                  </button>
                ))}
              </div>

              <div className="rounded-xl overflow-hidden border border-slate-800 bg-slate-900">
                <img
                  src={activeSampleObj.image}
                  alt={activeSampleObj.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-64 object-cover"
                />
                <div className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-white">{activeSampleObj.title}</p>
                    <p className="text-xs text-slate-400">{activeSampleObj.caption}</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleRunDemo}
                    disabled={demoLoading}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors disabled:opacity-60 whitespace-nowrap"
                  >
                    {demoLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    <span>{demoLoading ? 'Analyzing...' : 'Analyze with Gemini'}</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 p-6 rounded-xl bg-slate-900 border border-slate-800 min-h-[340px] flex flex-col justify-between">
              {demoResult ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <h3 className="text-base font-bold text-white">Structured AI Triage Output</h3>
                    <span className="text-xs font-mono tabular-nums text-teal-400">
                      Confidence: {Math.round(demoResult.confidenceScore * 100)}%
                    </span>
                  </div>
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                    <div>
                      <dt className="text-xs text-slate-400">Detected Category</dt>
                      <dd className="font-semibold text-white mt-0.5">
                        {CATEGORY_LABELS[demoResult.detectedCategory]}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-400">Estimated Severity</dt>
                      <dd className="font-semibold text-amber-300 mt-0.5">
                        {PRIORITY_LABELS[demoResult.estimatedSeverity]}
                      </dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-xs text-slate-400">Suggested Department</dt>
                      <dd className="font-semibold text-teal-300 mt-0.5">{demoResult.suggestedDepartment}</dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-xs text-slate-400">Visual Observation</dt>
                      <dd className="text-slate-200 mt-0.5 leading-relaxed">{demoResult.shortDescription}</dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-xs text-slate-400">Recommended Municipal Action</dt>
                      <dd className="text-slate-200 mt-0.5 leading-relaxed">{demoResult.recommendedAction}</dd>
                    </div>
                  </dl>
                  <p className="text-xs text-slate-400 pt-2 border-t border-slate-800">{demoNotice}</p>
                </div>
              ) : demoError ? (
                <div className="space-y-3 my-auto">
                  <p className="text-sm font-semibold text-amber-300">AI Service Notice</p>
                  <p className="text-sm text-slate-300 leading-relaxed">{demoError}</p>
                  <p className="text-xs text-slate-400">
                    In production intake, citizens can always override or submit complaints manually without waiting for AI.
                  </p>
                </div>
              ) : (
                <div className="space-y-3 my-auto text-center px-4">
                  <CheckCircle2 className="w-8 h-8 text-teal-400 mx-auto" />
                  <h3 className="text-base font-semibold text-white">Ready for live vision inspection</h3>
                  <p className="text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
                    Click &ldquo;Analyze with Gemini&rdquo; to inspect the selected Bhopal field photograph on the server and
                    preview structured category, severity, and department routing.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 7. Call to Action */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="p-8 sm:p-10 rounded-2xl bg-white border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <h2 className="text-2xl font-bold text-slate-900">Ready to report an issue in your Bhopal ward?</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Sign in with Google to submit geo-tagged civic reports, track real-time municipal updates, and verify repairs.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenTransparency}
              className="px-4 py-2.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 text-sm font-medium whitespace-nowrap"
            >
              Public Transparency
            </button>
            <button
              type="button"
              onClick={isSignedIn ? onEnterWorkspace : onOpenAuth}
              className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold whitespace-nowrap"
            >
              {isSignedIn ? 'Open Dashboard' : 'Sign In & Report'}
            </button>
          </div>
        </div>
      </section>

      {/* 8. Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <span>CivicPulse · Smart City Grievance &amp; Accountability Platform (Bhopal, MP)</span>
          <div className="flex items-center gap-6">
            <button type="button" onClick={onOpenTransparency} className="hover:text-slate-900">
              Transparency Portal
            </button>
            <button type="button" onClick={isSignedIn ? onEnterWorkspace : onOpenAuth} className="hover:text-slate-900">
              Citizen Access
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
