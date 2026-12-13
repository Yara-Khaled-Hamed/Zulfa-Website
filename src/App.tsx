import { useCallback, useEffect, useState } from 'react';
import { getRedirectResult, onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { auth } from './lib/firebase';
import {
  checkIsAdmin,
  getStudentProfile,
  listCohorts,
  listLecturesForCohort,
  listQuizzesForCohort,
  listSubmissionsForStudent,
} from './lib/academyService';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar, type ActiveSection } from './components/Navbar';
import { AuthPortal } from './components/AuthPortal';
import { StudentDashboard } from './components/StudentDashboard';
import { AdminConsole } from './components/AdminConsole';
import type {
  Cohort,
  Lecture,
  Quiz,
  QuizSubmission,
  StudentProfile,
} from './types/academy';

function ZulfiAcademyApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [cohorts, setCohorts] = useState<Cohort[]>([]);
  const [studentProfile, setStudentProfile] = useState<StudentProfile | null>(null);
  const [pinUnlocked, setPinUnlocked] = useState(false);

  const [lectures, setLectures] = useState<Lecture[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [submissions, setSubmissions] = useState<QuizSubmission[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [activeSection, setActiveSection] = useState<ActiveSection>('lectures');

  const loadWorkspaceData = useCallback(
    async (currentUser: User, adminFlag: boolean) => {
      setDataLoading(true);
      try {
        const [activeCohorts, profile] = await Promise.all([
          listCohorts(true),
          getStudentProfile(currentUser.uid),
        ]);
        setCohorts(activeCohorts);
        setStudentProfile(profile);

        if (profile) {
          const pinKey = `zulfi_pin_verified_${currentUser.uid}`;
          const verifiedSession = sessionStorage.getItem(pinKey) === '1';
          setPinUnlocked(verifiedSession);

          const [lecList, quizList, subList] = await Promise.all([
            listLecturesForCohort(profile.cohortId, false),
            listQuizzesForCohort(profile.cohortId, false),
            listSubmissionsForStudent(currentUser.uid),
          ]);
          setLectures(lecList);
          setQuizzes(quizList);
          setSubmissions(subList);
        } else if (adminFlag) {
          setPinUnlocked(true);
          setActiveSection('admin');
        }
      } finally {
        setDataLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void getRedirectResult(auth).catch((err) => {
      console.error('Google redirect auth error:', err);
    });

    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser && nextUser.emailVerified) {
        const adminFlag = await checkIsAdmin(nextUser.uid, nextUser.email);
        setIsAdmin(adminFlag);
        await loadWorkspaceData(nextUser, adminFlag);
      } else {
        setIsAdmin(false);
        setStudentProfile(null);
        setPinUnlocked(false);
        setLectures([]);
        setQuizzes([]);
        setSubmissions([]);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [loadWorkspaceData]);

  const handleAuthAction = async () => {
    if (user) {
      sessionStorage.removeItem(`zulfi_pin_verified_${user.uid}`);
      await signOut(auth);
      setActiveSection('lectures');
    } else {
      const el = document.getElementById('login-gate');
      el?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const isVerifiedUser = Boolean(user && user.emailVerified);
  const canViewPortal =
    isVerifiedUser &&
    ((Boolean(studentProfile) && pinUnlocked) || (isAdmin && activeSection === 'admin'));

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      <Navbar
        isAuthenticated={Boolean(user)}
        isAdmin={isAdmin}
        hasProfile={Boolean(studentProfile && pinUnlocked)}
        activeSection={activeSection}
        onNavigate={(section) => setActiveSection(section)}
        onAuthAction={handleAuthAction}
      />

      <div className="flex-1">
        {!authReady || dataLoading ? (
          <div className="max-w-7xl mx-auto px-4 sm:px-8 py-20 text-center text-sm text-slate-500">
            جارٍ تجهيز بوابة أكاديمية زلفي للعلم الشرعي...
          </div>
        ) : !canViewPortal ? (
          <AuthPortal
            user={user}
            cohorts={cohorts}
            existingProfile={studentProfile}
            pinUnlocked={pinUnlocked}
            isAdmin={isAdmin}
            onPinUnlocked={() => setPinUnlocked(true)}
            onProfileSaved={async (profile) => {
              setStudentProfile(profile);
              if (user) {
                await loadWorkspaceData(user, isAdmin);
              }
            }}
            onOpenAdminBootstrap={() => setActiveSection('admin')}
          />
        ) : activeSection === 'admin' && isAdmin ? (
          <AdminConsole
            onDataChanged={() => {
              if (user) void loadWorkspaceData(user, isAdmin);
            }}
          />
        ) : studentProfile ? (
          <StudentDashboard
            student={studentProfile}
            lectures={lectures}
            quizzes={quizzes}
            submissions={submissions}
            activeSection={activeSection === 'admin' ? 'lectures' : activeSection}
            onNavigate={(sec) => setActiveSection(sec)}
            onSubmissionAdded={(sub) =>
              setSubmissions((prev) => [...prev.filter((p) => p.id !== sub.id), sub])
            }
          />
        ) : null}
      </div>

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <span>أكاديمية زلفي للعلم الشرعي — منصة الطلبة والمحاضرات المجدولة</span>
          <span>جميع الحقوق محفوظة للأكاديمية</span>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ZulfiAcademyApp />
    </ErrorBoundary>
  );
}
