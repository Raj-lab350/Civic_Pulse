import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, sendEmailVerification, signOut, type User } from 'firebase/auth';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { auth } from './firebase';
import {
  ensureUserProfile,
  subscribeAllComplaintsAdmin,
  subscribeCitizenComplaints,
  subscribeNotifications,
  subscribePublicComplaints,
  subscribeWorkerComplaints,
  type NotificationRecord,
  type UserProfileRecord,
} from './services/civicService';
import { type FullComplaintRecord, type PublicComplaintRecord } from './shared/civicLogic';
import { AdminDashboard, type AdminSection } from './components/AdminDashboard';
import { AppShell } from './components/AppShell';
import { AuthModal } from './components/AuthModal';
import { CitizenDashboard, type CitizenSection } from './components/CitizenDashboard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage } from './components/LandingPage';
import { ReportProblemModal } from './components/ReportProblemModal';
import { ToastProviderWrapper } from './components/ToastWrapper';
import { TransparencyPortal } from './components/TransparencyPortal';
import { useUiFeedback } from './components/ToastContext';
import { WorkerDashboard } from './components/WorkerDashboard';

type AppRoute = 'landing' | 'transparency' | 'workspace';

function CivicPulseAppInner() {
  const { showToast } = useUiFeedback();
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileRecord | null>(null);

  const [route, setRoute] = useState<AppRoute>('landing');
  const [activeNav, setActiveNav] = useState<string>('citizen-overview');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);

  const [publicComplaints, setPublicComplaints] = useState<PublicComplaintRecord[]>([]);
  const [myComplaints, setMyComplaints] = useState<FullComplaintRecord[]>([]);
  const [workerComplaints, setWorkerComplaints] = useState<FullComplaintRecord[]>([]);
  const [adminComplaints, setAdminComplaints] = useState<FullComplaintRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);

  // Public transparency stream (zero PII)
  useEffect(() => {
    const unsub = subscribePublicComplaints(setPublicComplaints);
    return () => unsub();
  }, []);

  // Auth readiness gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setAuthReady(true);
        return;
      }

      try {
        const p = await ensureUserProfile(user);
        if (p.disabled) {
          await signOut(auth);
          setProfile(null);
          showToast('Account disabled', 'error', 'Contact a municipal administrator.');
        } else {
          setProfile(p);
          if (p.role === 'admin') {
            setActiveNav('admin-command');
          } else if (p.role === 'worker') {
            setActiveNav('worker-tasks');
          } else {
            setActiveNav('citizen-overview');
          }
          setRoute('workspace');
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Profile load failed', 'error');
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, [showToast]);

  // Role-scoped authenticated subscriptions
  useEffect(() => {
    if (!authReady || !profile || !firebaseUser?.emailVerified) {
      setMyComplaints([]);
      setWorkerComplaints([]);
      setAdminComplaints([]);
      setNotifications([]);
      return;
    }

    const unsubs: (() => void)[] = [];
    unsubs.push(subscribeCitizenComplaints(profile.uid, setMyComplaints));
    unsubs.push(subscribeNotifications(profile.uid, profile.role === 'admin', setNotifications));

    if (profile.role === 'worker') {
      unsubs.push(subscribeWorkerComplaints(profile.uid, setWorkerComplaints));
    }
    if (profile.role === 'admin') {
      unsubs.push(subscribeAllComplaintsAdmin(setAdminComplaints));
    }

    return () => {
      for (const u of unsubs) u();
    };
  }, [authReady, profile, firebaseUser?.emailVerified]);

  const unreadNotifications = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const handleSignOut = async () => {
    await signOut(auth);
    setRoute('landing');
    showToast('Signed out', 'info');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#081226] text-white flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-slate-300">
          <Loader2 className="w-5 h-5 animate-spin text-blue-500" />
          <span>Loading CivicPulse...</span>
        </div>
      </div>
    );
  }

  return (
    <>
      {route === 'landing' && (
        <LandingPage
          publicComplaints={publicComplaints}
          isSignedIn={Boolean(profile)}
          onOpenAuth={() => setAuthModalOpen(true)}
          onEnterWorkspace={() => setRoute('workspace')}
          onOpenTransparency={() => setRoute('transparency')}
        />
      )}

      {route === 'transparency' && (
        <TransparencyPortal
          publicComplaints={publicComplaints}
          isSignedIn={Boolean(profile)}
          onBack={() => setRoute(profile ? 'workspace' : 'landing')}
          onOpenAuth={() => (profile ? setRoute('workspace') : setAuthModalOpen(true))}
        />
      )}

      {route === 'workspace' && profile && (
        <AppShell
          profile={profile}
          activeNav={activeNav}
          onSelectNav={setActiveNav}
          onSignOut={handleSignOut}
          onOpenReportModal={() => setReportModalOpen(true)}
          onOpenLanding={() => setRoute('landing')}
          onOpenTransparency={() => setRoute('transparency')}
          unreadNotifications={unreadNotifications}
        >
          {firebaseUser && !firebaseUser.emailVerified ? (
            <div className="p-6 rounded-xl bg-amber-50 border border-amber-200 space-y-3 max-w-xl">
              <div className="flex items-center gap-2 text-amber-900 font-bold">
                <AlertTriangle className="w-5 h-5" />
                <h2>Verify Your Email Address</h2>
              </div>
              <p className="text-sm text-amber-800">
                Please verify your email ({firebaseUser.email}) using the link sent to your inbox, then refresh this
                page. Verified accounts are required to submit and update civic complaints.
              </p>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={async () => {
                    await sendEmailVerification(firebaseUser);
                    showToast('Verification link resent', 'info');
                  }}
                  className="px-4 py-2 rounded-lg bg-amber-900 text-white text-xs font-semibold"
                >
                  Resend Verification Email
                </button>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="px-4 py-2 rounded-lg border border-amber-300 text-amber-900 text-xs font-semibold"
                >
                  I Have Verified
                </button>
              </div>
            </div>
          ) : activeNav.startsWith('admin-') && profile.role === 'admin' ? (
            <AdminDashboard
              profile={profile}
              section={activeNav.replace('admin-', '') as AdminSection}
              allComplaints={adminComplaints}
            />
          ) : activeNav === 'worker-tasks' && profile.role === 'worker' ? (
            <WorkerDashboard profile={profile} assignedComplaints={workerComplaints} />
          ) : (
            <CitizenDashboard
              profile={profile}
              section={
                (activeNav.startsWith('citizen-') ? activeNav.replace('citizen-', '') : 'overview') as CitizenSection
              }
              myComplaints={myComplaints}
              publicComplaints={publicComplaints}
              notifications={notifications}
              onOpenReportModal={() => setReportModalOpen(true)}
              onProfileUpdated={setProfile}
            />
          )}
        </AppShell>
      )}

      {route === 'workspace' && !profile && (
        <LandingPage
          publicComplaints={publicComplaints}
          isSignedIn={false}
          onOpenAuth={() => setAuthModalOpen(true)}
          onEnterWorkspace={() => setAuthModalOpen(true)}
          onOpenTransparency={() => setRoute('transparency')}
        />
      )}

      <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />

      {profile && firebaseUser?.emailVerified && (
        <ReportProblemModal
          open={reportModalOpen}
          onClose={() => setReportModalOpen(false)}
          profile={profile}
          publicComplaints={publicComplaints}
        />
      )}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProviderWrapper>
        <CivicPulseAppInner />
      </ToastProviderWrapper>
    </ErrorBoundary>
  );
}
