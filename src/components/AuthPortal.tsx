import { useState, type FormEvent } from 'react';
import {
  createUserWithEmailAndPassword,
  reload,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  type User,
} from 'firebase/auth';
import {
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  FileText,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { auth, firebaseProjectId, googleProvider, sha256Hex } from '../lib/firebase';
import { createOrUpdateStudentProfile } from '../lib/academyService';
import type { Cohort, StudentProfile } from '../types/academy';

interface AuthPortalProps {
  user: User | null;
  cohorts: Cohort[];
  existingProfile: StudentProfile | null;
  pinUnlocked: boolean;
  onPinUnlocked: () => void;
  onProfileSaved: (profile: StudentProfile) => void;
  onOpenAdminBootstrap?: () => void;
  isAdmin: boolean;
}

export function AuthPortal({
  user,
  cohorts,
  existingProfile,
  pinUnlocked,
  onPinUnlocked,
  onProfileSaved,
  onOpenAdminBootstrap,
  isAdmin,
}: AuthPortalProps) {
  const [authMode, setAuthMode] = useState<'google' | 'password'>('google');
  const [passwordFlow, setPasswordFlow] = useState<'login' | 'register'>('login');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [errorCode, setErrorCode] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const firebaseProvidersUrl = `https://console.firebase.google.com/project/${firebaseProjectId}/authentication/providers`;
  const firebaseSettingsUrl = `https://console.firebase.google.com/project/${firebaseProjectId}/authentication/settings`;
  const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';
  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;

  // Onboarding / Cohort Enrollment State
  const [fullName, setFullName] = useState(user?.displayName || '');
  const [selectedCohortId, setSelectedCohortId] = useState(cohorts[0]?.id || '');
  const [cohortCode, setCohortCode] = useState('');
  const [personalPin, setPersonalPin] = useState('');

  // Returning PIN Lock State
  const [unlockPin, setUnlockPin] = useState('');

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setErrorCode('');
    setInfoMsg('');
    setBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      console.error('Google sign-in error:', err);
      const code = (err as { code?: string })?.code || 'unknown';
      setErrorCode(code);
      if (code === 'auth/popup-closed-by-user') {
        setErrorMsg('تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية.');
      } else if (code === 'auth/unauthorized-domain') {
        setErrorMsg(
          `هذا النطاق (${currentHost}) غير مضاف بعد في قائمة النطاقات المصرح بها (Authorized domains) في Firebase Auth.`
        );
      } else if (code === 'auth/popup-blocked' || code === 'auth/cancelled-popup-request') {
        setErrorMsg(
          'حظر المتصفح النافذة المنبثقة لتسجيل الدخول. يمكنك السماح بالنوافذ المنبثقة لهذا الموقع أو استخدام خيار الدخول البديل أدناه.'
        );
      } else if (code === 'auth/operation-not-allowed') {
        setErrorMsg('تسجيل الدخول بحساب Google غير مفعّل في لوحة Firebase Authentication.');
      } else if (code === 'auth/network-request-failed') {
        setErrorMsg('تعذر الاتصال بخدمة المصادقة. تأكد من الاتصال بالإنترنت وعدم حظر نطاقات Google أو Firebase.');
      } else {
        setErrorMsg(`تعذر تسجيل الدخول عبر Google (رمز الخطأ: ${code}).`);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleRedirectFallback = async () => {
    setErrorMsg('');
    setErrorCode('');
    setBusy(true);
    try {
      await signInWithRedirect(auth, googleProvider);
    } catch (err: unknown) {
      console.error('Google redirect error:', err);
      const code = (err as { code?: string })?.code || 'unknown';
      setErrorCode(code);
      setErrorMsg(`تعذر تسجيل الدخول عبر إعادة التوجيه (رمز الخطأ: ${code}).`);
      setBusy(false);
    }
  };

  const handleEmailPasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setErrorCode('');
    setInfoMsg('');
    const trimmedEmail = emailInput.trim();
    if (!trimmedEmail || !passwordInput) {
      setErrorMsg('يرجى إدخال البريد الإلكتروني (Gmail) والرقم السري.');
      return;
    }
    setBusy(true);
    try {
      if (passwordFlow === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, passwordInput);
        await sendEmailVerification(cred.user);
        setInfoMsg(
          'تم إنشاء الحساب وإرسال رابط تفعيل إلى بريدك الإلكتروني. يرجى تأكيد البريد ثم الضغط على تحديث الحالة.'
        );
      } else {
        await signInWithEmailAndPassword(auth, trimmedEmail, passwordInput);
      }
    } catch (err: unknown) {
      console.error('Email/password auth error:', err);
      const code = (err as { code?: string })?.code || 'unknown';
      setErrorCode(code);
      if (code === 'auth/operation-not-allowed') {
        setErrorMsg(
          'مزود البريد وكلمة المرور (Email/Password) غير مفعّل في لوحة Firebase Console بعد. يجب على المشرف تفعيله من Firebase Authentication -> Sign-in method، أو الدخول مباشرة عبر حساب Google.'
        );
      } else if (code === 'auth/email-already-in-use') {
        setErrorMsg('هذا البريد مسجل بالفعل. انتقل إلى تبويب "لديّ حساب مسبقاً".');
      } else if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
        setErrorMsg('البريد الإلكتروني أو الرقم السري غير صحيح.');
      } else if (code === 'auth/weak-password') {
        setErrorMsg('يجب أن يتكون الرقم السري من 6 أحرف أو أرقام على الأقل.');
      } else {
        setErrorMsg(`حدث خطأ أثناء المصادقة (رمز الخطأ: ${code}).`);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCheckEmailVerification = async () => {
    if (!auth.currentUser) return;
    setBusy(true);
    setErrorMsg('');
    try {
      await reload(auth.currentUser);
      if (auth.currentUser.emailVerified) {
        window.location.reload();
      } else {
        setErrorMsg('لم يتم تأكيد البريد الإلكتروني بعد. تحقق من صندوق الوارد أو الرسائل غير المرغوب فيها.');
      }
    } catch {
      setErrorMsg('تعذر تحديث حالة التحقق، حاول مرة أخرى.');
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteEnrollment = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !user.email) return;
    setErrorMsg('');

    const trimmedName = fullName.trim();
    if (trimmedName.length < 2) {
      setErrorMsg('يرجى إدخال الاسم الكامل للطالب.');
      return;
    }
    const targetCohort = cohorts.find((c) => c.id === (selectedCohortId || cohorts[0]?.id));
    if (!targetCohort) {
      setErrorMsg('لا توجد دفعة متاحة حالياً. تواصل مع مشرف الأكاديمية.');
      return;
    }
    if (personalPin.trim().length < 4 || personalPin.trim().length > 16) {
      setErrorMsg('يجب أن يتكون الرقم السري الشخصي من 4 إلى 16 رقماً أو حرفاً.');
      return;
    }

    setBusy(true);
    try {
      if (targetCohort.requiresCode) {
        const enteredHash = await sha256Hex(cohortCode.trim());
        if (enteredHash !== targetCohort.accessCodeHash) {
          setErrorMsg('كود الانضمام الخاص بهذه الدفعة غير صحيح.');
          setBusy(false);
          return;
        }
      }

      const saved = await createOrUpdateStudentProfile({
        uid: user.uid,
        fullName: trimmedName,
        email: user.email,
        cohortId: targetCohort.id,
        cohortName: targetCohort.name,
        pinPlain: personalPin.trim(),
      });
      sessionStorage.setItem(`zulfi_pin_verified_${user.uid}`, '1');
      onProfileSaved(saved);
      onPinUnlocked();
    } catch {
      setErrorMsg('تعذر حفظ ملف الطالب. تأكد من صحة البيانات أو تواصل مع الإدارة.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyPin = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !existingProfile) return;
    setErrorMsg('');
    if (!unlockPin.trim()) {
      setErrorMsg('أدخل الرقم السري الخاص بك للمتابعة.');
      return;
    }
    setBusy(true);
    try {
      const enteredHash = await sha256Hex(unlockPin.trim());
      if (enteredHash === existingProfile.pinHash) {
        sessionStorage.setItem(`zulfi_pin_verified_${user.uid}`, '1');
        onPinUnlocked();
      } else {
        setErrorMsg('الرقم السري غير مطابق. يرجى المحاولة مرة أخرى.');
      }
    } finally {
      setBusy(false);
    }
  };

  // Case A: User signed in via email/password, waiting for verification
  if (user && !user.emailVerified) {
    return (
      <section className="max-w-xl mx-auto px-4 py-16">
        <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-5">
          <div className="flex items-center gap-3 text-amber-700">
            <Mail className="w-6 h-6 shrink-0" />
            <h1 className="text-2xl font-bold text-slate-900">تأكيد البريد الإلكتروني</h1>
          </div>
          <p className="text-slate-600 leading-relaxed">
            تم إرسال رسالة تأكيد إلى البريد <span className="font-mono text-slate-900" dir="ltr">{user.email}</span>.
            افتح الرسالة واضغط على رابط التفعيل ثم اضغط الزر أدناه للدخول إلى بوابة أكاديمية زلفي.
          </p>
          {errorMsg && (
            <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
              {errorMsg}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={handleCheckEmailVerification}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#064E3B] text-white text-sm font-medium rounded-lg hover:bg-[#053e2f] disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>تم التفعيل — متابعة الدخول</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleSignIn}
              className="px-4 py-2.5 border border-slate-300 text-slate-700 text-sm font-medium rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              أو الدخول مباشرة بحساب Google
            </button>
          </div>
        </div>
      </section>
    );
  }

  // Case B: User verified, profile exists, needs personal secret PIN to unlock portal
  if (user && existingProfile && !pinUnlocked) {
    return (
      <section className="max-w-lg mx-auto px-4 py-16">
        <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-6">
          <div className="space-y-2">
            <p className="text-xs font-medium text-[#064E3B]">
              {existingProfile.cohortName} · {existingProfile.email}
            </p>
            <h1 className="text-3xl font-bold text-slate-900">
              مرحباً يا {existingProfile.fullName}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              أدخل الرقم السري الخاص بك لفتح المحاضرات المسجلة والماتيريال والاختبارات.
            </p>
          </div>

          <form onSubmit={handleVerifyPin} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="unlock-pin" className="block text-sm font-medium text-slate-700">
                الرقم السري للطالب
              </label>
              <div className="relative">
                <input
                  id="unlock-pin"
                  type="password"
                  value={unlockPin}
                  onChange={(e) => setUnlockPin(e.target.value)}
                  placeholder="أدخل الرقم السري"
                  className="w-full px-4 py-2.5 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#064E3B]/25 focus:border-[#064E3B]"
                  required
                />
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
              </div>
            </div>

            {errorMsg && (
              <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 px-5 bg-[#064E3B] text-white text-sm font-medium rounded-lg hover:bg-[#053e2f] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {busy ? 'جارٍ التحقق...' : 'فتح البوابة العلمية'}
            </button>
          </form>
        </div>
      </section>
    );
  }

  // Case C: User signed in & verified, needs to complete Cohort Enrollment & Personal Secret PIN
  if (user && !existingProfile) {
    const activeCohortObj = cohorts.find((c) => c.id === (selectedCohortId || cohorts[0]?.id));
    return (
      <section className="max-w-2xl mx-auto px-4 py-12">
        <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-6">
          <div className="space-y-2 border-b border-slate-100 pb-5">
            <p className="text-xs font-medium text-[#064E3B]">
              حساب Gmail موثق · {user.email}
            </p>
            <h1 className="text-3xl font-bold text-slate-900">إتمام تسجيل الطالب في الدفعة</h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              اختر دفعتك الدراسية وأنشئ الرقم السري الخاص بك للوصول إلى المحاضرات والماتيريال والاختبارات.
            </p>
          </div>

          {cohorts.length === 0 ? (
            <div className="space-y-4 py-4">
              <p className="text-slate-700">
                لم يتم تفعيل أي دفعة دراسية في المنصة حتى الآن.
              </p>
              {isAdmin && onOpenAdminBootstrap && (
                <button
                  type="button"
                  onClick={onOpenAdminBootstrap}
                  className="px-5 py-2.5 bg-[#064E3B] text-white text-sm font-medium rounded-lg hover:bg-[#053e2f] cursor-pointer"
                >
                  الانتقال إلى لوحة الإدارة لإنشاء الدفعات
                </button>
              )}
            </div>
          ) : (
            <form onSubmit={handleCompleteEnrollment} className="space-y-5">
              <div className="space-y-1.5">
                <label htmlFor="student-fullname" className="block text-sm font-medium text-slate-700">
                  الاسم الكامل
                </label>
                <input
                  id="student-fullname"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="مثال: عبد الله بن محمد السالم"
                  className="w-full px-4 py-2.5 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#064E3B]/25 focus:border-[#064E3B]"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="cohort-select" className="block text-sm font-medium text-slate-700">
                  الدفعة الدراسية
                </label>
                <select
                  id="cohort-select"
                  value={selectedCohortId || cohorts[0]?.id}
                  onChange={(e) => setSelectedCohortId(e.target.value)}
                  className="w-full px-4 py-2.5 border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#064E3B]/25 focus:border-[#064E3B]"
                >
                  {cohorts.map((cohort) => (
                    <option key={cohort.id} value={cohort.id}>
                      {cohort.name} ({cohort.termLabel})
                    </option>
                  ))}
                </select>
                {activeCohortObj && (
                  <p className="text-xs text-slate-500">{activeCohortObj.description}</p>
                )}
              </div>

              {activeCohortObj?.requiresCode && (
                <div className="space-y-1.5">
                  <label htmlFor="cohort-code" className="block text-sm font-medium text-slate-700">
                    كود الانضمام للدفعة
                  </label>
                  <input
                    id="cohort-code"
                    type="text"
                    value={cohortCode}
                    onChange={(e) => setCohortCode(e.target.value)}
                    placeholder="أدخل الكود المرسل من إدارة الدفعة"
                    className="w-full px-4 py-2.5 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#064E3B]/25 focus:border-[#064E3B]"
                    required
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="personal-pin" className="block text-sm font-medium text-slate-700">
                  الرقم السري الشخصي للدخول (٤ إلى ١٦ خانة)
                </label>
                <input
                  id="personal-pin"
                  type="password"
                  value={personalPin}
                  onChange={(e) => setPersonalPin(e.target.value)}
                  placeholder="اختر رقماً سرياً تحفظه للدخول دائماً"
                  className="w-full px-4 py-2.5 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#064E3B]/25 focus:border-[#064E3B]"
                  required
                />
              </div>

              {errorMsg && (
                <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                  {errorMsg}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="px-6 py-2.5 bg-[#064E3B] text-white text-sm font-medium rounded-lg hover:bg-[#053e2f] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {busy ? 'جارٍ التسجيل...' : 'تأكيد التسجيل ودخول المنصة'}
                </button>
                {isAdmin && onOpenAdminBootstrap && (
                  <button
                    type="button"
                    onClick={onOpenAdminBootstrap}
                    className="px-4 py-2.5 border border-slate-300 text-slate-700 text-sm font-medium rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    الدخول كمشرف إلى لوحة الإدارة
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      </section>
    );
  }

  // Case D: Public Landing + Student Login Gate (Unauthenticated)
  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-8 py-10 space-y-16">
      {/* Two-Column Hero Split (items-stretch balanced) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 relative rounded-xl overflow-hidden border border-slate-200 min-h-[380px] flex flex-col justify-end bg-[#064E3B]">
          <img
            src="/src/assets/images/hero_zulfi_academy_1797191165439.jpg"
            alt="مكتبة أكاديمية زلفي للعلم الشرعي"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/15" />
          <div className="relative z-10 p-8 sm:p-10 space-y-4 text-white">
            <p className="text-xs sm:text-sm font-medium text-emerald-200">
              تأصيل علمي منهجي · دفعات منتظمة · اختبارات مجدولة
            </p>
            <h1 className="text-3xl sm:text-5xl font-bold leading-tight text-balance">
              بوابة أكاديمية زلفي للعلم الشرعي
            </h1>
            <p className="text-sm sm:text-base text-slate-200 max-w-xl leading-relaxed">
              منصة الطلبة لمتابعة المحاضرات المسجلة وفق جدول نزول كل دفعة، وتحميل الماتيريال العلمية المرفقة، وأداء الاختبارات في مواعيدها المحددة.
            </p>
          </div>
        </div>

        {/* Login & Registration Gate */}
        <div
          id="login-gate"
          className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-7 sm:p-8 flex flex-col justify-between space-y-6"
        >
          <div className="space-y-4">
            <div className="space-y-1.5">
              <h2 className="text-2xl font-bold text-slate-900">دخول الطلبة</h2>
              <p className="text-sm text-slate-600">
                سجّل الدخول بحساب Gmail الخاص بك للوصول إلى دفعتك والرقم السري.
              </p>
            </div>

            {/* Segmented Mode Control */}
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('google');
                  setErrorMsg('');
                }}
                className={`py-2 px-3 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  authMode === 'google'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                حساب Gmail (Google)
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('password');
                  setErrorMsg('');
                }}
                className={`py-2 px-3 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  authMode === 'password'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                البريد والرقم السري
              </button>
            </div>

            {authMode === 'google' ? (
              <div className="space-y-4 pt-2">
                <p className="text-sm text-slate-600 leading-relaxed">
                  الدخول بحساب Google يوثّق بريدك Gmail فوراً، ثم تتيح لك المنصة اختيار دفعتك وتعيين الرقم السري الشخصي لحماية حسابك.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleGoogleSignIn}
                  className="w-full py-3 px-5 bg-[#064E3B] text-white text-sm font-medium rounded-lg hover:bg-[#053e2f] disabled:opacity-60 transition-colors flex items-center justify-center gap-2.5 cursor-pointer"
                >
                  <ShieldCheck className="w-5 h-5" />
                  <span>{busy ? 'جارٍ الاتصال...' : 'تسجيل الدخول بحساب Gmail'}</span>
                </button>
              </div>
            ) : (
              <form onSubmit={handleEmailPasswordSubmit} className="space-y-4 pt-1">
                <div className="flex items-center gap-4 text-xs font-medium border-b border-slate-100 pb-2">
                  <button
                    type="button"
                    onClick={() => setPasswordFlow('login')}
                    className={`cursor-pointer ${
                      passwordFlow === 'login' ? 'text-[#064E3B] font-semibold' : 'text-slate-500'
                    }`}
                  >
                    لديّ حساب مسبقاً
                  </button>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <button
                    type="button"
                    onClick={() => setPasswordFlow('register')}
                    className={`cursor-pointer ${
                      passwordFlow === 'register' ? 'text-[#064E3B] font-semibold' : 'text-slate-500'
                    }`}
                  >
                    تسجيل طالب جديد
                  </button>
                </div>

                <div className="space-y-1">
                  <label htmlFor="auth-email" className="block text-xs font-medium text-slate-700">
                    البريد الإلكتروني (Gmail)
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    dir="ltr"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="student@gmail.com"
                    className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#064E3B]/25 focus:border-[#064E3B]"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="auth-password" className="block text-xs font-medium text-slate-700">
                    الرقم السري (كلمة المرور)
                  </label>
                  <input
                    id="auth-password"
                    type="password"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#064E3B]/25 focus:border-[#064E3B]"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 px-5 bg-[#064E3B] text-white text-sm font-medium rounded-lg hover:bg-[#053e2f] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {busy
                    ? 'جارٍ المعالجة...'
                    : passwordFlow === 'register'
                    ? 'إنشاء حساب طالب جديد'
                    : 'دخول إلى المنصة'}
                </button>
              </form>
            )}

            {errorMsg && (
              <div className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg p-3.5 space-y-2.5 leading-relaxed">
                <p>{errorMsg}</p>

                {errorCode === 'auth/unauthorized-domain' && (
                  <div className="pt-1 border-t border-red-200/70 space-y-1.5">
                    <p className="font-medium">
                      أضف النطاق التالي في إعدادات Firebase Auth:
                      <span className="block font-mono text-[11px] bg-white border border-red-200 rounded px-2 py-1 mt-1 select-all" dir="ltr">
                        {currentHost}
                      </span>
                    </p>
                    <a
                      href={firebaseSettingsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-medium text-red-900 underline hover:text-red-700"
                    >
                      <span>فتح صفحة Authorized domains في Firebase Console</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}

                {authMode === 'google' &&
                  (errorCode === 'auth/popup-blocked' ||
                    errorCode === 'auth/cancelled-popup-request' ||
                    (errorCode && errorCode !== 'auth/popup-closed-by-user' && errorCode !== 'auth/unauthorized-domain')) && (
                    <div className="pt-1 border-t border-red-200/70 flex flex-wrap items-center gap-2">
                      {!isInIframe ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleGoogleRedirectFallback}
                          className="px-3 py-1.5 bg-white border border-red-300 text-red-900 rounded-md font-medium hover:bg-red-100/60 cursor-pointer"
                        >
                          جرب الدخول بدون نافذة منبثقة (إعادة التوجيه)
                        </button>
                      ) : (
                        <a
                          href={typeof window !== 'undefined' ? window.location.href : '#'}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-red-300 text-red-900 rounded-md font-medium hover:bg-red-100/60"
                        >
                          <span>فتح البوابة في تبويب مستقل لتسجيل الدخول</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  )}

                {errorCode === 'auth/operation-not-allowed' && (
                  <div className="pt-1 border-t border-red-200/70">
                    <a
                      href={firebaseProvidersUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-medium text-red-900 underline hover:text-red-700"
                    >
                      <span>فتح صفحة Sign-in providers في Firebase Console</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}
              </div>
            )}
            {infoMsg && (
              <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-3 leading-relaxed">
                {infoMsg}
              </p>
            )}
          </div>

          <div className="pt-4 border-t border-slate-100 text-xs text-slate-500 flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>محاضرات كل دفعة ومواعيد الاختبارات مرتبطة بحساب الطالب المسجل.</span>
          </div>
        </div>
      </section>

      {/* Curriculum & Portal Pillars Strip */}
      <section id="curriculum-overview" className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <article id="schedule-system" className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="h-44 overflow-hidden bg-slate-100">
            <img
              src="/src/assets/images/card_scholarly_lecture_1797191164888.jpg"
              alt="المحاضرات المسجلة"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-6 space-y-2">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <BookOpen className="w-4 h-4 text-[#064E3B]" />
              <span>المحاضرات المسجلة</span>
              <span aria-hidden="true">·</span>
              <span>جدول أسبوعي</span>
            </div>
            <h3 className="text-xl font-bold text-slate-900">نزول المحاضرات في أيام محددة</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              تُفتح كل محاضرة مسجلة لطلبة الدفعة تلقائياً في اليوم والساعة المحددين في الخطة الدراسية.
            </p>
          </div>
        </article>

        <article className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="h-44 overflow-hidden bg-slate-100">
            <img
              src="/src/assets/images/card_sharia_manuscripts_1797191164897.jpg"
              alt="الماتيريال والملخصات العلمية"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-6 space-y-2">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <FileText className="w-4 h-4 text-[#064E3B]" />
              <span>الماتيريال العلمية</span>
              <span aria-hidden="true">·</span>
              <span>مذكرات ومراجع</span>
            </div>
            <h3 className="text-xl font-bold text-slate-900">ماتيريال متكاملة لكل محاضرة</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              ملخص نصي منسق لكل درس مع إرفاق ملفات PDF والعروض والمراجع الشرعية الخاصة بالمحاضرة.
            </p>
          </div>
        </article>

        <article id="quiz-system" className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <CalendarClock className="w-4 h-4 text-[#064E3B]" />
              <span>الاختبارات الموقوتة</span>
              <span aria-hidden="true">·</span>
              <span>تقييم فوري</span>
            </div>
            <h3 className="text-xl font-bold text-slate-900">مواعيد فتح وإغلاق دقيقة</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              لكل محاضرة اختبار مرتبط بموعد فتح وموعد إغلاق محددين، مع تصحيح آلي فوري ومراجعة للإجابات الصحيحة.
            </p>
          </div>
          <div className="pt-4 border-t border-slate-100 space-y-2 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#064E3B] shrink-0" />
              <span>فصل تام بين مناهج الدفعات</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#064E3B] shrink-0" />
              <span>سجل درجات محفوظ لكل طالب</span>
            </div>
          </div>
        </article>
      </section>
    </main>
  );
}
