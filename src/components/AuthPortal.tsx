import { useState, type FormEvent } from 'react';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
  reload,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  updatePassword,
  type User,
} from 'firebase/auth';
import {
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import firestoreRulesText from '../../firestore.rules?raw';
import { auth, firebaseProjectId, googleProvider, sha256Hex } from '../lib/firebase';
import {
  createOrUpdateStudentProfile,
  markPreEnrolledClaimed,
  saveAdminOwnPassword,
  updateStudentOwnAccount,
} from '../lib/academyService';
import type { Cohort, PreEnrolledStudent, StudentProfile } from '../types/academy';

interface AuthPortalProps {
  user: User | null;
  cohorts: Cohort[];
  existingProfile: StudentProfile | null;
  pinUnlocked: boolean;
  isAdmin: boolean;
  adminUnlocked: boolean;
  adminPasswordHash: string | null;
  preEnrolled: PreEnrolledStudent | null;
  onPinUnlocked: () => void;
  onProfileSaved: (profile: StudentProfile) => void;
  onAdminUnlocked: (newHash?: string) => void;
}

export function AuthPortal({
  user,
  cohorts,
  existingProfile,
  pinUnlocked,
  isAdmin,
  adminUnlocked,
  adminPasswordHash,
  preEnrolled,
  onPinUnlocked,
  onProfileSaved,
  onAdminUnlocked,
}: AuthPortalProps) {
  const [authMode, setAuthMode] = useState<'google' | 'password'>('google');
  const [passwordFlow, setPasswordFlow] = useState<'login' | 'register'>('login');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [errorCode, setErrorCode] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [copiedHost, setCopiedHost] = useState(false);
  const [copiedRules, setCopiedRules] = useState(false);

  const firebaseProvidersUrl = `https://console.firebase.google.com/project/${firebaseProjectId}/authentication/providers`;
  const firebaseSettingsUrl = `https://console.firebase.google.com/project/${firebaseProjectId}/authentication/settings`;
  const firebaseRulesUrl = `https://console.firebase.google.com/project/${firebaseProjectId}/firestore/rules`;
  const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';
  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;

  const handleCopyHost = async () => {
    if (!currentHost || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(currentHost);
      setCopiedHost(true);
      window.setTimeout(() => setCopiedHost(false), 2500);
    } catch {
      // Fallback: text stays selectable inside the UI box
    }
  };

  const handleCopyRules = async () => {
    if (!navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(firestoreRulesText);
      setCopiedRules(true);
      window.setTimeout(() => setCopiedRules(false), 3000);
    } catch {
      // Fallback: ignore if clipboard is blocked
    }
  };

  const classifyFirestoreFailure = (err: unknown, fallbackMsg: string, isAdminAction = false) => {
    const rawMsg = (err instanceof Error ? err.message : String(err)).toLowerCase();
    if (
      rawMsg.includes('missing or insufficient permissions') ||
      rawMsg.includes('permission-denied') ||
      rawMsg.includes('permission_denied')
    ) {
      return {
        code: 'rules-mismatch',
        message: isAdminAction
          ? 'تعذر حفظ كلمة مرور المشرف لأن قواعد الأمان المنشورة في Firebase Console تحتاج تحديثاً بنسخة firestore.rules الحالية.'
          : 'رفضت قاعدة بيانات Firebase هذه العملية بسبب اختلاف قواعد الأمان المنشورة في Firebase Console (firestore.rules).',
      };
    }
    if (rawMsg.includes('the client is offline') || rawMsg.includes('unavailable')) {
      return {
        code: 'offline',
        message: 'تعذر الاتصال بقاعدة البيانات حالياً. تحقق من اتصال الإنترنت وأعد المحاولة.',
      };
    }
    return { code: '', message: fallbackMsg };
  };

  const renderRulesHelper = () => (
    <div className="pt-2.5 border-t border-red-200/80 space-y-2 text-xs text-red-900">
      <p className="font-medium">
        لحل المشكلة فوراً: انسخ قواعد الأمان المحدثة، ثم افتح Firebase Rules وحدّد النص القديم بـ Ctrl+A والصق الجديد بـ Ctrl+V واضغط Publish:
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleCopyRules}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-red-300 text-red-900 rounded-md font-medium hover:bg-red-100/60 cursor-pointer"
        >
          <Copy className="w-3.5 h-3.5" />
          <span>{copiedRules ? 'تم نسخ القواعد! الصقها الآن' : 'نسخ كود القواعد (firestore.rules)'}</span>
        </button>
        <a
          href={firebaseRulesUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-900 text-white rounded-md font-medium hover:bg-red-800"
        >
          <span>فتح Firebase Firestore Rules</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    </div>
  );

  // Onboarding / Cohort Enrollment State
  const [fullName, setFullName] = useState(user?.displayName || preEnrolled?.fullName || '');
  const [selectedCohortId, setSelectedCohortId] = useState(
    preEnrolled?.cohortId || cohorts[0]?.id || ''
  );
  const [cohortCode, setCohortCode] = useState('');
  const [personalPin, setPersonalPin] = useState('');

  // Returning PIN Lock State
  const [unlockPin, setUnlockPin] = useState('');

  // Admin Password Gate State
  const [adminPinInput, setAdminPinInput] = useState('');
  const [adminPinConfirm, setAdminPinConfirm] = useState('');

  // Pre-enrolled / Mandatory Password Change State
  const [defaultPinVerify, setDefaultPinVerify] = useState('123456');
  const [newPersonalPass, setNewPersonalPass] = useState('');
  const [confirmPersonalPass, setConfirmPersonalPass] = useState('');

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setErrorCode('');
    setInfoMsg('');
    setBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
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
      const code = (err as { code?: string })?.code || 'unknown';
      setErrorCode(code);
      if (code === 'auth/unauthorized-domain') {
        setErrorMsg(
          `هذا النطاق (${currentHost}) غير مضاف بعد في قائمة النطاقات المصرح بها (Authorized domains) في Firebase Auth.`
        );
      } else {
        setErrorMsg(`تعذر تسجيل الدخول عبر إعادة التوجيه (رمز الخطأ: ${code}).`);
      }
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
        try {
          await signInWithEmailAndPassword(auth, trimmedEmail, passwordInput);
        } catch (loginErr: unknown) {
          const loginCode = (loginErr as { code?: string })?.code || 'unknown';
          if (
            (loginCode === 'auth/invalid-credential' || loginCode === 'auth/user-not-found') &&
            passwordInput.trim() === '123456'
          ) {
            try {
              const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, '123456');
              await sendEmailVerification(cred.user);
              setInfoMsg(
                'تم تجهيز حسابك المبدئي بكلمة المرور الافتراضية (123456) وإرسال رابط تفعيل إلى بريدك الإلكتروني. بعد تأكيد البريد أو الدخول بحساب Google سيُطلب منك تغيير كلمة المرور فوراً.'
              );
              return;
            } catch (createErr: unknown) {
              const createCode = (createErr as { code?: string })?.code || 'unknown';
              if (createCode === 'auth/email-already-in-use') {
                throw loginErr;
              }
              throw createErr;
            }
          }
          throw loginErr;
        }
      }
    } catch (err: unknown) {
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
        await auth.currentUser.getIdToken(true);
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

  const syncAuthPasswordIfPresent = async (newPass: string, fallbackCurrentPass?: string) => {
    if (!user || !user.email) return;
    const hasPasswordProvider = user.providerData.some((p) => p.providerId === 'password');
    if (!hasPasswordProvider) return;

    try {
      await updatePassword(user, newPass);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/requires-recent-login' && fallbackCurrentPass) {
        try {
          const cred = EmailAuthProvider.credential(user.email, fallbackCurrentPass);
          await reauthenticateWithCredential(user, cred);
          await updatePassword(user, newPass);
        } catch {
          // Keep Firestore pinHash updated even if Firebase Auth reauth could not complete silently
        }
      }
    }
  };

  const handleAdminGateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !user.email) return;
    setErrorMsg('');
    setErrorCode('');

    const entered = adminPinInput.trim();
    if (!entered) {
      setErrorMsg('يرجى إدخال كلمة مرور المشرف الخاصة بهذا البريد.');
      return;
    }

    setBusy(true);
    try {
      if (!adminPasswordHash) {
        if (entered.length < 4) {
          setErrorMsg('يجب أن تتكون كلمة مرور المشرف من 4 خانات على الأقل.');
          setBusy(false);
          return;
        }
        if (entered !== adminPinConfirm.trim()) {
          setErrorMsg('كلمتا المرور غير متطابقتين.');
          setBusy(false);
          return;
        }
        const savedHash = await saveAdminOwnPassword({
          uid: user.uid,
          email: user.email,
          name: user.displayName || 'مشرف الأكاديمية',
          plainPassword: entered,
        });
        sessionStorage.setItem(`zulfi_admin_unlocked_${user.uid}`, '1');
        onAdminUnlocked(savedHash);
      } else {
        const enteredHash = await sha256Hex(entered);
        if (enteredHash !== adminPasswordHash) {
          setErrorMsg('كلمة مرور المشرف غير صحيحة لهذا البريد.');
          setBusy(false);
          return;
        }
        sessionStorage.setItem(`zulfi_admin_unlocked_${user.uid}`, '1');
        onAdminUnlocked();
      }
    } catch (err: unknown) {
      const classified = classifyFirestoreFailure(
        err,
        'تعذر التحقق من كلمة مرور المشرف. حاول مرة أخرى.',
        true
      );
      setErrorCode(classified.code);
      setErrorMsg(classified.message);
    } finally {
      setBusy(false);
    }
  };

  const handleForceChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !existingProfile) return;
    setErrorMsg('');
    setErrorCode('');

    const cleanNew = newPersonalPass.trim();
    if (cleanNew.length < 6) {
      setErrorMsg('يجب أن تتكون كلمة المرور الجديدة من 6 خانات على الأقل.');
      return;
    }
    if (cleanNew === '123456') {
      setErrorMsg('يرجى اختيار كلمة مرور جديدة مختلفة عن كلمة المرور الافتراضية (123456).');
      return;
    }
    if (cleanNew !== confirmPersonalPass.trim()) {
      setErrorMsg('كلمتا المرور غير متطابقتين.');
      return;
    }

    setBusy(true);
    try {
      await syncAuthPasswordIfPresent(cleanNew, '123456');
      const updated = await updateStudentOwnAccount({
        uid: user.uid,
        fullName: existingProfile.fullName,
        newPinPlain: cleanNew,
        clearMustChangePassword: true,
      });
      sessionStorage.setItem(`zulfi_pin_verified_${user.uid}`, '1');
      onProfileSaved(updated);
      onPinUnlocked();
    } catch (err: unknown) {
      const classified = classifyFirestoreFailure(
        err,
        'تعذر تحديث كلمة المرور. يرجى المحاولة مرة أخرى.'
      );
      setErrorCode(classified.code);
      setErrorMsg(classified.message);
    } finally {
      setBusy(false);
    }
  };

  const handleCompletePreEnrolled = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !user.email || !preEnrolled) return;
    setErrorMsg('');
    setErrorCode('');

    const enteredDefault = defaultPinVerify.trim();
    const cleanNew = newPersonalPass.trim();
    const cleanName = (fullName || preEnrolled.fullName).trim();

    if (cleanName.length < 2) {
      setErrorMsg('يرجى التحقق من كتابة الاسم الكامل.');
      return;
    }
    if (!enteredDefault) {
      setErrorMsg('يرجى إدخال كلمة المرور الافتراضية الحالية (123456).');
      return;
    }
    if (cleanNew.length < 6) {
      setErrorMsg('يجب أن تتكون كلمة المرور الجديدة من 6 خانات على الأقل.');
      return;
    }
    if (cleanNew === '123456') {
      setErrorMsg('لا يمكن الإبقاء على كلمة المرور الافتراضية (123456). يرجى اختيار كلمة مرور شخصية جديدة.');
      return;
    }
    if (cleanNew !== confirmPersonalPass.trim()) {
      setErrorMsg('كلمتا المرور الجديدتان غير متطابقتين.');
      return;
    }

    setBusy(true);
    try {
      const enteredDefaultHash = await sha256Hex(enteredDefault);
      if (enteredDefaultHash !== preEnrolled.defaultPinHash) {
        setErrorMsg('كلمة المرور الافتراضية غير صحيحة (كلمة المرور الافتراضية هي 123456).');
        setBusy(false);
        return;
      }

      await syncAuthPasswordIfPresent(cleanNew, enteredDefault);

      const saved = await createOrUpdateStudentProfile({
        uid: user.uid,
        fullName: cleanName,
        email: user.email,
        cohortId: preEnrolled.cohortId,
        cohortName: preEnrolled.cohortName,
        pinPlain: cleanNew,
        mustChangePassword: false,
      });
      await markPreEnrolledClaimed(preEnrolled.email);
      sessionStorage.setItem(`zulfi_pin_verified_${user.uid}`, '1');
      onProfileSaved(saved);
      onPinUnlocked();
    } catch (err: unknown) {
      const classified = classifyFirestoreFailure(
        err,
        'تعذر تفعيل حساب الطالب في الدفعة. حاول مرة أخرى أو تواصل مع الإدارة.'
      );
      setErrorCode(classified.code);
      setErrorMsg(classified.message);
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteEnrollment = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !user.email) return;
    setErrorMsg('');
    setErrorCode('');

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
        mustChangePassword: false,
      });
      sessionStorage.setItem(`zulfi_pin_verified_${user.uid}`, '1');
      onProfileSaved(saved);
      onPinUnlocked();
    } catch (err: unknown) {
      const classified = classifyFirestoreFailure(
        err,
        'تعذر حفظ ملف الطالب. تأكد من صحة البيانات أو تواصل مع الإدارة.'
      );
      setErrorCode(classified.code);
      setErrorMsg(classified.message);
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
        <div className="bg-white border border-[#E8DFC8] rounded-xl p-8 space-y-5">
          <div className="flex items-center gap-3 text-[#9E6B0D]">
            <Mail className="w-6 h-6 shrink-0" />
            <h1 className="text-2xl font-bold text-[#0B1D42]">تأكيد البريد الإلكتروني</h1>
          </div>
          <p className="text-slate-600 leading-relaxed">
            تم إرسال رسالة تأكيد إلى البريد <span className="font-mono text-[#0B1D42]" dir="ltr">{user.email}</span>.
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
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#0F2D6B] text-white text-sm font-medium rounded-lg hover:bg-[#091E4A] disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>تم التفعيل — متابعة الدخول</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleSignIn}
              className="px-4 py-2.5 border border-[#E8DFC8] text-[#0B1D42] text-sm font-medium rounded-lg hover:bg-[#F5EFE0] cursor-pointer"
            >
              أو الدخول مباشرة بحساب Google
            </button>
          </div>
        </div>
      </section>
    );
  }

  // Case A2: Authorized Admin Email -> must unlock with email-specific admin password
  if (user && user.emailVerified && isAdmin && !adminUnlocked) {
    const isSettingInitial = !adminPasswordHash;
    return (
      <section className="max-w-lg mx-auto px-4 py-16">
        <div className="bg-white border border-[#E8DFC8] rounded-xl p-8 space-y-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-[#0F2D6B]">
              <ShieldCheck className="w-4 h-4 text-[#C89020]" />
              <span>حساب إداري مصرح له</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono" dir="ltr">{user.email}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#0B1D42]">
              {isSettingInitial ? 'تعيين كلمة مرور جديدة للوحة الإدارة' : 'تأكيد كلمة مرور المشرف'}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              {isSettingInitial
                ? 'نظراً لأن هذا البريد مخول لإدارة الأكاديمية وهذه المرة الأولى للدخول، اختر أي كلمة مرور جديدة من عندك (٤ خانات فأكثر) لحماية تبويب الإدارة مستقبلاً.'
                : 'لا تظهر لوحة إدارة الأكاديمية إلا بعد إدخال كلمة المرور الخاصة بهذا البريد الإداري.'}
            </p>
          </div>

          <form onSubmit={handleAdminGateSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="admin-pin-input" className="block text-sm font-medium text-slate-700">
                {isSettingInitial ? 'اختر كلمة المرور الإدارية الجديدة (٤ خانات فأكثر)' : 'كلمة مرور المشرف'}
              </label>
              <div className="relative">
                <input
                  id="admin-pin-input"
                  type="password"
                  value={adminPinInput}
                  onChange={(e) => setAdminPinInput(e.target.value)}
                  placeholder={isSettingInitial ? 'اكتب أي كلمة مرور جديدة تختارها' : 'أدخل كلمة المرور الخاصة بالإدارة'}
                  className="w-full px-4 py-2.5 border border-[#DDD2B5] rounded-lg text-[#0B1D42] focus:outline-none focus:ring-2 focus:ring-[#0F2D6B]/20 focus:border-[#0F2D6B]"
                  required
                />
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
              </div>
            </div>

            {isSettingInitial && (
              <div className="space-y-1.5">
                <label htmlFor="admin-pin-confirm" className="block text-sm font-medium text-slate-700">
                  تأكيد كلمة المرور الإدارية
                </label>
                <input
                  id="admin-pin-confirm"
                  type="password"
                  value={adminPinConfirm}
                  onChange={(e) => setAdminPinConfirm(e.target.value)}
                  placeholder="أعد كتابة كلمة المرور"
                  className="w-full px-4 py-2.5 border border-[#DDD2B5] rounded-lg text-[#0B1D42] focus:outline-none focus:ring-2 focus:ring-[#0F2D6B]/20 focus:border-[#0F2D6B]"
                  required
                />
              </div>
            )}

            {errorMsg && (
              <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3.5 space-y-2 leading-relaxed">
                <p>{errorMsg}</p>
                {errorCode === 'rules-mismatch' && renderRulesHelper()}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 px-5 bg-[#0F2D6B] text-white text-sm font-medium rounded-lg hover:bg-[#091E4A] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {busy
                ? 'جارٍ التحقق...'
                : isSettingInitial
                ? 'حفظ كلمة المرور وفتح لوحة الإدارة'
                : 'فتح تبويب إدارة الأكاديمية'}
            </button>
          </form>
        </div>
      </section>
    );
  }

  // Case B1: Existing student profile flagged to change default password
  if (user && existingProfile && existingProfile.mustChangePassword) {
    return (
      <section className="max-w-lg mx-auto px-4 py-16">
        <div className="bg-white border border-[#E8DFC8] rounded-xl p-8 space-y-6">
          <div className="space-y-2">
            <p className="text-xs font-medium text-[#0F2D6B]">
              {existingProfile.cohortName} · {existingProfile.email}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#0B1D42]">
              تغيير كلمة المرور الافتراضية
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              مرحباً يا {existingProfile.fullName}. لحماية حسابك، يرجى استبدال كلمة المرور الافتراضية بكلمة مرور شخصية جديدة قبل الدخول إلى البوابة.
            </p>
          </div>

          <form onSubmit={handleForceChangePassword} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="force-new-pass" className="block text-sm font-medium text-slate-700">
                كلمة المرور الجديدة (٦ خانات فأكثر)
              </label>
              <input
                id="force-new-pass"
                type="password"
                value={newPersonalPass}
                onChange={(e) => setNewPersonalPass(e.target.value)}
                placeholder="أدخل كلمة مرور شخصية جديدة"
                className="w-full px-4 py-2.5 border border-[#DDD2B5] rounded-lg text-[#0B1D42] focus:outline-none focus:ring-2 focus:ring-[#0F2D6B]/20 focus:border-[#0F2D6B]"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="force-confirm-pass" className="block text-sm font-medium text-slate-700">
                تأكيد كلمة المرور الجديدة
              </label>
              <input
                id="force-confirm-pass"
                type="password"
                value={confirmPersonalPass}
                onChange={(e) => setConfirmPersonalPass(e.target.value)}
                placeholder="أعد كتابة كلمة المرور الجديدة"
                className="w-full px-4 py-2.5 border border-[#DDD2B5] rounded-lg text-[#0B1D42] focus:outline-none focus:ring-2 focus:ring-[#0F2D6B]/20 focus:border-[#0F2D6B]"
                required
              />
            </div>

            {errorMsg && (
              <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3.5 space-y-2 leading-relaxed">
                <p>{errorMsg}</p>
                {errorCode === 'rules-mismatch' && renderRulesHelper()}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 px-5 bg-[#0F2D6B] text-white text-sm font-medium rounded-lg hover:bg-[#091E4A] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {busy ? 'جارٍ التحديث...' : 'اعتماد كلمة المرور الجديدة ودخول المنصة'}
            </button>
          </form>
        </div>
      </section>
    );
  }

  // Case B2: User verified, profile exists, needs personal secret PIN to unlock portal
  if (user && existingProfile && !pinUnlocked) {
    return (
      <section className="max-w-lg mx-auto px-4 py-16">
        <div className="bg-white border border-[#E8DFC8] rounded-xl p-8 space-y-6">
          <div className="space-y-2">
            <p className="text-xs font-medium text-[#0F2D6B]">
              {existingProfile.cohortName} · {existingProfile.email}
            </p>
            <h1 className="text-3xl font-bold text-[#0B1D42]">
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
                  className="w-full px-4 py-2.5 border border-[#DDD2B5] rounded-lg text-[#0B1D42] focus:outline-none focus:ring-2 focus:ring-[#0F2D6B]/20 focus:border-[#0F2D6B]"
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
              className="w-full py-2.5 px-5 bg-[#0F2D6B] text-white text-sm font-medium rounded-lg hover:bg-[#091E4A] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {busy ? 'جارٍ التحقق...' : 'فتح البوابة العلمية'}
            </button>
          </form>
        </div>
      </section>
    );
  }

  // Case C1: Pre-enrolled student from Excel -> first login -> forced password change from 123456
  if (user && !existingProfile && preEnrolled) {
    return (
      <section className="max-w-xl mx-auto px-4 py-12">
        <div className="bg-white border border-[#E8DFC8] rounded-xl p-8 space-y-6">
          <div className="space-y-2 border-b border-[#EFE8D5] pb-5">
            <p className="text-xs font-medium text-[#0F2D6B]">
              مسجّل مسبقاً في {preEnrolled.cohortName} · {user.email}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#0B1D42]">
              مرحباً يا {preEnrolled.fullName}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              أدرجت إدارة الأكاديمية اسمك وبريدك ضمن الدفعة بكلمة المرور الافتراضية (<span className="font-mono font-semibold text-[#0B1D42]" dir="ltr">123456</span>). يرجى تغيير كلمة المرور الآن إلى كلمة مرور شخصية خاصة بك لإتمام التفعيل.
            </p>
          </div>

          <form onSubmit={handleCompletePreEnrolled} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">الاسم المسجل</label>
                <input
                  type="text"
                  value={fullName || preEnrolled.fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3.5 py-2 border border-[#DDD2B5] rounded-lg text-sm text-[#0B1D42]"
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">الدفعة المعينة</label>
                <input
                  type="text"
                  value={preEnrolled.cohortName}
                  disabled
                  className="w-full px-3.5 py-2 border border-[#E8DFC8] bg-[#FBF7EC] text-slate-700 rounded-lg text-sm"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="default-pin-verify" className="block text-xs font-medium text-slate-700">
                كلمة المرور الافتراضية الحالية (من ١ إلى ٦)
              </label>
              <input
                id="default-pin-verify"
                type="password"
                value={defaultPinVerify}
                onChange={(e) => setDefaultPinVerify(e.target.value)}
                className="w-full px-3.5 py-2 border border-[#DDD2B5] rounded-lg text-sm text-[#0B1D42]"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="pre-new-pass" className="block text-xs font-medium text-slate-700">
                  كلمة المرور الجديدة (٦ خانات فأكثر)
                </label>
                <input
                  id="pre-new-pass"
                  type="password"
                  value={newPersonalPass}
                  onChange={(e) => setNewPersonalPass(e.target.value)}
                  placeholder="اختر كلمة مرور جديدة"
                  className="w-full px-3.5 py-2 border border-[#DDD2B5] rounded-lg text-sm text-[#0B1D42]"
                  required
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="pre-confirm-pass" className="block text-xs font-medium text-slate-700">
                  تأكيد كلمة المرور الجديدة
                </label>
                <input
                  id="pre-confirm-pass"
                  type="password"
                  value={confirmPersonalPass}
                  onChange={(e) => setConfirmPersonalPass(e.target.value)}
                  placeholder="أعد كتابة كلمة المرور"
                  className="w-full px-3.5 py-2 border border-[#DDD2B5] rounded-lg text-sm text-[#0B1D42]"
                  required
                />
              </div>
            </div>

            {errorMsg && (
              <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3.5 space-y-2 leading-relaxed">
                <p>{errorMsg}</p>
                {errorCode === 'rules-mismatch' && renderRulesHelper()}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 px-5 bg-[#0F2D6B] text-white text-sm font-medium rounded-lg hover:bg-[#091E4A] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {busy ? 'جارٍ التفعيل...' : 'تغيير كلمة المرور ودخول الدفعة'}
            </button>
          </form>
        </div>
      </section>
    );
  }

  // Case C2: User signed in & verified, needs to complete Cohort Enrollment & Personal Secret PIN
  if (user && !existingProfile) {
    const activeCohortObj = cohorts.find((c) => c.id === (selectedCohortId || cohorts[0]?.id));
    return (
      <section className="max-w-2xl mx-auto px-4 py-12">
        <div className="bg-white border border-[#E8DFC8] rounded-xl p-8 space-y-6">
          <div className="space-y-2 border-b border-[#EFE8D5] pb-5">
            <p className="text-xs font-medium text-[#0F2D6B]">
              حساب Gmail موثق · {user.email}
            </p>
            <h1 className="text-3xl font-bold text-[#0B1D42]">إتمام تسجيل الطالب في الدفعة</h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              اختر دفعتك الدراسية وأنشئ الرقم السري الخاص بك للوصول إلى المحاضرات والماتيريال والاختبارات.
            </p>
          </div>

          {cohorts.length === 0 ? (
            <div className="space-y-4 py-4">
              <p className="text-slate-700">
                لم يتم تفعيل أي دفعة دراسية في المنصة حتى الآن.
              </p>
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
                  className="w-full px-4 py-2.5 border border-[#DDD2B5] rounded-lg text-[#0B1D42] focus:outline-none focus:ring-2 focus:ring-[#0F2D6B]/20 focus:border-[#0F2D6B]"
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
                  className="w-full px-4 py-2.5 border border-[#DDD2B5] rounded-lg bg-white text-[#0B1D42] focus:outline-none focus:ring-2 focus:ring-[#0F2D6B]/20 focus:border-[#0F2D6B]"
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
                    className="w-full px-4 py-2.5 border border-[#DDD2B5] rounded-lg text-[#0B1D42] focus:outline-none focus:ring-2 focus:ring-[#0F2D6B]/20 focus:border-[#0F2D6B]"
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
                  className="w-full px-4 py-2.5 border border-[#DDD2B5] rounded-lg text-[#0B1D42] focus:outline-none focus:ring-2 focus:ring-[#0F2D6B]/20 focus:border-[#0F2D6B]"
                  required
                />
              </div>

              {errorMsg && (
                <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3.5 space-y-2 leading-relaxed">
                  <p>{errorMsg}</p>
                  {errorCode === 'rules-mismatch' && renderRulesHelper()}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="px-6 py-2.5 bg-[#0F2D6B] text-white text-sm font-medium rounded-lg hover:bg-[#091E4A] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {busy ? 'جارٍ التسجيل...' : 'تأكيد التسجيل ودخول المنصة'}
                </button>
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
        <div className="lg:col-span-7 relative rounded-xl overflow-hidden border border-[#D49B28]/50 min-h-[380px] flex flex-col justify-end bg-[#0F2D6B]">
          <img
            src="/src/assets/images/hero_zulfi_academy_1797191165439.jpg"
            alt="مكتبة أكاديمية زلفي للعلم الشرعي"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#081636]/92 via-[#0F2D6B]/60 to-[#0F2D6B]/20" />
          <div className="relative z-10 p-8 sm:p-10 space-y-4 text-white">
            <p className="text-xs sm:text-sm font-medium text-[#F3D37A]">
              تأصيل علمي منهجي · دفعات منتظمة · اختبارات مجدولة
            </p>
            <h1 className="text-3xl sm:text-5xl font-bold leading-tight text-balance">
              بوابة أكاديمية زلفي للعلم الشرعي
            </h1>
            <p className="text-sm sm:text-base text-[#F5EFE0] max-w-xl leading-relaxed">
              منصة الطلبة لمتابعة المحاضرات المسجلة وفق جدول نزول كل دفعة، وتحميل الماتيريال العلمية المرفقة، وأداء الاختبارات في مواعيدها المحددة.
            </p>
          </div>
        </div>

        {/* Login & Registration Gate */}
        <div
          id="login-gate"
          className="lg:col-span-5 bg-white border border-[#E8DFC8] rounded-xl p-7 sm:p-8 flex flex-col justify-between space-y-6"
        >
          <div className="space-y-4">
            <div className="space-y-1.5">
              <h2 className="text-2xl font-bold text-[#0F2D6B]">دخول الطلبة</h2>
              <p className="text-sm text-slate-600">
                سجّل الدخول بحساب Gmail الخاص بك للوصول إلى دفعتك والرقم السري.
              </p>
            </div>

            {/* Segmented Mode Control */}
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#F5EFE0] rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('google');
                  setErrorMsg('');
                }}
                className={`py-2 px-3 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  authMode === 'google'
                    ? 'bg-white text-[#0F2D6B] shadow-sm'
                    : 'text-slate-600 hover:text-[#0B1D42]'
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
                    ? 'bg-white text-[#0F2D6B] shadow-sm'
                    : 'text-slate-600 hover:text-[#0B1D42]'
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
                  className="w-full py-3 px-5 bg-[#0F2D6B] text-white text-sm font-medium rounded-lg hover:bg-[#091E4A] disabled:opacity-60 transition-colors flex items-center justify-center gap-2.5 cursor-pointer"
                >
                  <ShieldCheck className="w-5 h-5 text-[#F3D37A]" />
                  <span>{busy ? 'جارٍ الاتصال...' : 'تسجيل الدخول بحساب Gmail'}</span>
                </button>
              </div>
            ) : (
              <form onSubmit={handleEmailPasswordSubmit} className="space-y-4 pt-1">
                <div className="flex items-center gap-4 text-xs font-medium border-b border-[#EFE8D5] pb-2">
                  <button
                    type="button"
                    onClick={() => setPasswordFlow('login')}
                    className={`cursor-pointer ${
                      passwordFlow === 'login' ? 'text-[#0F2D6B] font-semibold' : 'text-slate-500'
                    }`}
                  >
                    لديّ حساب مسبقاً
                  </button>
                  <span aria-hidden="true" className="text-[#D49B28]/60">·</span>
                  <button
                    type="button"
                    onClick={() => setPasswordFlow('register')}
                    className={`cursor-pointer ${
                      passwordFlow === 'register' ? 'text-[#0F2D6B] font-semibold' : 'text-slate-500'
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
                    className="w-full px-3.5 py-2 border border-[#DDD2B5] rounded-lg text-sm text-[#0B1D42] focus:outline-none focus:ring-2 focus:ring-[#0F2D6B]/20 focus:border-[#0F2D6B]"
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
                    className="w-full px-3.5 py-2 border border-[#DDD2B5] rounded-lg text-sm text-[#0B1D42] focus:outline-none focus:ring-2 focus:ring-[#0F2D6B]/20 focus:border-[#0F2D6B]"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 px-5 bg-[#0F2D6B] text-white text-sm font-medium rounded-lg hover:bg-[#091E4A] disabled:opacity-60 transition-colors cursor-pointer"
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
                  <div className="pt-2 border-t border-red-200/70 space-y-2.5">
                    <div className="space-y-1">
                      <p className="font-medium">
                        لإتاحة تسجيل الدخول بحساب Google على هذا الرابط، أضف النطاق التالي في Firebase Auth:
                      </p>
                      <div className="flex items-center gap-2">
                        <span
                          className="flex-1 font-mono text-[11px] bg-white border border-red-200 rounded px-2.5 py-1.5 select-all truncate"
                          dir="ltr"
                        >
                          {currentHost}
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyHost}
                          className="px-2.5 py-1.5 bg-white border border-red-200 text-red-900 rounded font-medium hover:bg-red-100/60 shrink-0 cursor-pointer"
                        >
                          {copiedHost ? 'تم النسخ' : 'نسخ النطاق'}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <a
                        href={firebaseSettingsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-medium text-red-900 underline hover:text-red-700"
                      >
                        <span>فتح Authorized domains في Firebase</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode('password');
                          setErrorMsg('');
                          setErrorCode('');
                        }}
                        className="px-3 py-1.5 bg-[#0F2D6B] text-white rounded-md font-medium hover:bg-[#091E4A] cursor-pointer"
                      >
                        الدخول بالبريد والرقم السري الآن
                      </button>
                    </div>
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
              <p className="text-xs text-[#0F2D6B] bg-[#F5EFE0] border border-[#D49B28]/50 rounded-lg p-3 leading-relaxed">
                {infoMsg}
              </p>
            )}
          </div>

          <div className="pt-4 border-t border-[#EFE8D5] text-xs text-slate-600 flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-[#C89020] shrink-0" />
            <span>محاضرات كل دفعة ومواعيد الاختبارات مرتبطة بحساب الطالب المسجل.</span>
          </div>
        </div>
      </section>

      {/* Curriculum & Portal Pillars Strip */}
      <section id="curriculum-overview" className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <article id="schedule-system" className="bg-white border border-[#E8DFC8] rounded-xl overflow-hidden flex flex-col">
          <div className="h-44 overflow-hidden bg-[#F5EFE0]">
            <img
              src="/src/assets/images/card_scholarly_lecture_1797191164888.jpg"
              alt="المحاضرات المسجلة"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-6 space-y-2">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <BookOpen className="w-4 h-4 text-[#0F2D6B]" />
              <span>المحاضرات المسجلة</span>
              <span aria-hidden="true">·</span>
              <span>جدول أسبوعي</span>
            </div>
            <h3 className="text-xl font-bold text-[#0B1D42]">نزول المحاضرات في أيام محددة</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              تُفتح كل محاضرة مسجلة لطلبة الدفعة تلقائياً في اليوم والساعة المحددين في الخطة الدراسية.
            </p>
          </div>
        </article>

        <article className="bg-white border border-[#E8DFC8] rounded-xl overflow-hidden flex flex-col">
          <div className="h-44 overflow-hidden bg-[#F5EFE0]">
            <img
              src="/src/assets/images/card_sharia_manuscripts_1797191164897.jpg"
              alt="الماتيريال والملخصات العلمية"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-6 space-y-2">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <FileText className="w-4 h-4 text-[#0F2D6B]" />
              <span>الماتيريال العلمية</span>
              <span aria-hidden="true">·</span>
              <span>مذكرات ومراجع</span>
            </div>
            <h3 className="text-xl font-bold text-[#0B1D42]">ماتيريال متكاملة لكل محاضرة</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              ملخص نصي منسق لكل درس مع إرفاق ملفات PDF والعروض والمراجع الشرعية الخاصة بالمحاضرة.
            </p>
          </div>
        </article>

        <article id="quiz-system" className="bg-white border border-[#E8DFC8] rounded-xl p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <CalendarClock className="w-4 h-4 text-[#C89020]" />
              <span>الاختبارات الموقوتة</span>
              <span aria-hidden="true">·</span>
              <span>تقييم فوري</span>
            </div>
            <h3 className="text-xl font-bold text-[#0B1D42]">مواعيد فتح وإغلاق دقيقة</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              لكل محاضرة اختبار مرتبط بموعد فتح وموعد إغلاق محددين، مع تصحيح آلي فوري ومراجعة للإجابات الصحيحة.
            </p>
          </div>
          <div className="pt-4 border-t border-[#EFE8D5] space-y-2 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#0F2D6B] shrink-0" />
              <span>فصل تام بين مناهج الدفعات</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#C89020] shrink-0" />
              <span>سجل درجات محفوظ لكل طالب</span>
            </div>
          </div>
        </article>
      </section>
    </main>
  );
}
