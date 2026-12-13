import { useEffect, useState, type FormEvent } from 'react';
import {
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Database,
  Edit3,
  Plus,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { auth, BOOTSTRAPPED_ADMIN_EMAIL } from '../lib/firebase';
import {
  addAdminEmail,
  deleteCohort,
  deleteLecture,
  deleteQuiz,
  listAdminEmails,
  listAllLectures,
  listAllQuizzes,
  listAllStudents,
  listAllSubmissions,
  listCohorts,
  removeAdminEmail,
  saveCohort,
  saveLecture,
  saveQuiz,
  seedSampleCurriculum,
  updateStudentStatus,
} from '../lib/academyService';
import {
  formatArabicDateShort,
  fromLocalDateTimeInput,
  toLocalDateTimeInput,
} from '../lib/scheduleUtils';
import {
  SUBJECT_OPTIONS,
  type AdminEmailEntry,
  type Cohort,
  type Lecture,
  type LectureMaterial,
  type MaterialType,
  type Quiz,
  type QuizQuestion,
  type QuizSubmission,
  type StudentProfile,
  type SubjectName,
} from '../types/academy';

interface AdminConsoleProps {
  onDataChanged: () => void;
}

type AdminTab = 'cohorts' | 'lectures' | 'quizzes' | 'students' | 'admins';

export function AdminConsole({ onDataChanged }: AdminConsoleProps) {
  const isPrimaryAdmin =
    auth.currentUser?.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

  const [tab, setTab] = useState<AdminTab>('cohorts');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [cohorts, setCohorts] = useState<Cohort[]>([]);
  const [lectures, setLectures] = useState<Lecture[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [submissions, setSubmissions] = useState<QuizSubmission[]>([]);
  const [adminEmails, setAdminEmails] = useState<AdminEmailEntry[]>([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Admin Email Form State
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminNote, setNewAdminNote] = useState('');

  // Cohort Form State
  const [editingCohortId, setEditingCohortId] = useState<string | undefined>();
  const [cohortName, setCohortName] = useState('');
  const [cohortDesc, setCohortDesc] = useState('');
  const [cohortTerm, setCohortTerm] = useState('العام الدراسي ١٤٤٨ هـ');
  const [cohortActive, setCohortActive] = useState(true);
  const [cohortRequiresCode, setCohortRequiresCode] = useState(false);
  const [cohortCodePlain, setCohortCodePlain] = useState('');

  // Lecture Form State
  const [editingLectureId, setEditingLectureId] = useState<string | undefined>();
  const [lecCohortId, setLecCohortId] = useState('');
  const [lecTitle, setLecTitle] = useState('');
  const [lecSubject, setLecSubject] = useState<SubjectName>('العقيدة');
  const [lecLecturer, setLecLecturer] = useState('');
  const [lecOrder, setLecOrder] = useState(1);
  const [lecReleaseLocal, setLecReleaseLocal] = useState(() =>
    toLocalDateTimeInput(new Date().toISOString())
  );
  const [lecDuration, setLecDuration] = useState(45);
  const [lecVideoUrl, setLecVideoUrl] = useState('');
  const [lecAudioUrl, setLecAudioUrl] = useState('');
  const [lecSummary, setLecSummary] = useState('');
  const [lecPublished, setLecPublished] = useState(true);
  const [lecMaterials, setLecMaterials] = useState<LectureMaterial[]>([
    { title: '', type: 'pdf', url: '' },
  ]);

  // Quiz Form State
  const [editingQuizId, setEditingQuizId] = useState<string | undefined>();
  const [quizCohortId, setQuizCohortId] = useState('');
  const [quizLectureId, setQuizLectureId] = useState('');
  const [quizTitle, setQuizTitle] = useState('');
  const [quizInstructions, setQuizInstructions] = useState(
    'أجب عن جميع الأسئلة قبل انتهاء الوقت المحدد.'
  );
  const [quizOpenLocal, setQuizOpenLocal] = useState(() =>
    toLocalDateTimeInput(new Date().toISOString())
  );
  const [quizCloseLocal, setQuizCloseLocal] = useState(() =>
    toLocalDateTimeInput(new Date(Date.now() + 2 * 86_400_000).toISOString())
  );
  const [quizDuration, setQuizDuration] = useState(20);
  const [quizPassing, setQuizPassing] = useState(60);
  const [quizPublished, setQuizPublished] = useState(true);
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([
    { prompt: '', options: ['', '', '', ''], correctIndex: 0 },
  ]);

  const loadAllAdminData = async () => {
    setLoading(true);
    try {
      const [cList, lList, qList, sList, subList, adminList] = await Promise.all([
        listCohorts(false),
        listAllLectures(),
        listAllQuizzes(),
        listAllStudents(),
        listAllSubmissions(),
        isPrimaryAdmin ? listAdminEmails() : Promise.resolve([]),
      ]);
      setCohorts(cList);
      setLectures(lList);
      setQuizzes(qList);
      setStudents(sList);
      setSubmissions(subList);
      setAdminEmails(adminList);
      if (!lecCohortId && cList[0]) setLecCohortId(cList[0].id);
      if (!quizCohortId && cList[0]) setQuizCohortId(cList[0].id);
      if (!quizLectureId && lList[0]) setQuizLectureId(lList[0].id);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAllAdminData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSeedDemo = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await seedSampleCurriculum();
      setFeedback({ type: 'ok', text: res.message });
      await loadAllAdminData();
      onDataChanged();
    } catch {
      setFeedback({ type: 'err', text: 'تعذر إضافة المنهج التجريبي.' });
    } finally {
      setBusy(false);
    }
  };

  // --- Cohort Handlers ---
  const resetCohortForm = () => {
    setEditingCohortId(undefined);
    setCohortName('');
    setCohortDesc('');
    setCohortTerm('العام الدراسي ١٤٤٨ هـ');
    setCohortActive(true);
    setCohortRequiresCode(false);
    setCohortCodePlain('');
  };

  const handleSaveCohort = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const existing = cohorts.find((c) => c.id === editingCohortId);
      await saveCohort({
        id: editingCohortId,
        name: cohortName,
        description: cohortDesc,
        termLabel: cohortTerm,
        isActive: cohortActive,
        requiresCode: cohortRequiresCode,
        plainAccessCode: cohortCodePlain,
        existingAccessCodeHash: existing?.accessCodeHash,
      });
      setFeedback({ type: 'ok', text: editingCohortId ? 'تم تحديث بيانات الدفعة.' : 'تمت إضافة الدفعة بنجاح.' });
      resetCohortForm();
      await loadAllAdminData();
      onDataChanged();
    } catch {
      setFeedback({ type: 'err', text: 'تعذر حفظ الدفعة. تحقق من صحة الحقول.' });
    } finally {
      setBusy(false);
    }
  };

  // --- Lecture Handlers ---
  const resetLectureForm = () => {
    setEditingLectureId(undefined);
    setLecTitle('');
    setLecSubject('العقيدة');
    setLecLecturer('');
    setLecOrder(lectures.length + 1);
    setLecReleaseLocal(toLocalDateTimeInput(new Date().toISOString()));
    setLecDuration(45);
    setLecVideoUrl('');
    setLecAudioUrl('');
    setLecSummary('');
    setLecPublished(true);
    setLecMaterials([{ title: '', type: 'pdf', url: '' }]);
  };

  const handleSaveLecture = async (e: FormEvent) => {
    e.preventDefault();
    const targetCohort = lecCohortId || cohorts[0]?.id;
    if (!targetCohort) {
      setFeedback({ type: 'err', text: 'أنشئ دفعة أولاً قبل إضافة المحاضرات.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await saveLecture({
        id: editingLectureId,
        cohortId: targetCohort,
        title: lecTitle,
        subject: lecSubject,
        lecturerName: lecLecturer,
        orderIndex: Number(lecOrder) || 1,
        releaseAt: fromLocalDateTimeInput(lecReleaseLocal),
        durationMinutes: Number(lecDuration) || 45,
        videoUrl: lecVideoUrl,
        audioUrl: lecAudioUrl,
        summary: lecSummary,
        materials: lecMaterials,
        isPublished: lecPublished,
      });
      setFeedback({ type: 'ok', text: editingLectureId ? 'تم تحديث المحاضرة.' : 'تمت إضافة المحاضرة والماتيريال.' });
      resetLectureForm();
      await loadAllAdminData();
      onDataChanged();
    } catch {
      setFeedback({ type: 'err', text: 'تعذر حفظ المحاضرة. تأكد من جميع الحقول.' });
    } finally {
      setBusy(false);
    }
  };

  // --- Quiz Handlers ---
  const resetQuizForm = () => {
    setEditingQuizId(undefined);
    setQuizTitle('');
    setQuizInstructions('أجب عن جميع الأسئلة قبل انتهاء الوقت المحدد.');
    setQuizOpenLocal(toLocalDateTimeInput(new Date().toISOString()));
    setQuizCloseLocal(toLocalDateTimeInput(new Date(Date.now() + 2 * 86_400_000).toISOString()));
    setQuizDuration(20);
    setQuizPassing(60);
    setQuizPublished(true);
    setQuizQuestions([{ prompt: '', options: ['', '', '', ''], correctIndex: 0 }]);
  };

  const handleSaveQuiz = async (e: FormEvent) => {
    e.preventDefault();
    const targetCohort = quizCohortId || cohorts[0]?.id;
    const cohortLectures = lectures.filter((l) => l.cohortId === targetCohort);
    const targetLecture =
      cohortLectures.find((l) => l.id === quizLectureId) || cohortLectures[0];
    if (!targetCohort || !targetLecture) {
      setFeedback({ type: 'err', text: 'اختر دفعة ومحاضرة مرتبطة بالاختبار أولاً.' });
      return;
    }
    const validQuestions = quizQuestions.filter(
      (q) => q.prompt.trim().length >= 2 && q.options.filter((o) => o.trim()).length >= 2
    );
    if (validQuestions.length === 0) {
      setFeedback({ type: 'err', text: 'أضف سؤالاً واحداً على الأقل مع خيارين للإجابة.' });
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      await saveQuiz({
        id: editingQuizId,
        cohortId: targetCohort,
        lectureId: targetLecture.id,
        lectureTitle: targetLecture.title,
        title: quizTitle,
        instructions: quizInstructions,
        openAt: fromLocalDateTimeInput(quizOpenLocal),
        closeAt: fromLocalDateTimeInput(quizCloseLocal),
        durationMinutes: Number(quizDuration) || 20,
        passingScore: Number(quizPassing) || 60,
        questions: validQuestions.map((q) => ({
          prompt: q.prompt,
          options: q.options.filter((o) => o.trim()),
          correctIndex: Math.min(q.correctIndex, q.options.filter((o) => o.trim()).length - 1),
        })),
        isPublished: quizPublished,
      });
      setFeedback({ type: 'ok', text: editingQuizId ? 'تم تحديث الاختبار.' : 'تم إنشاء الاختبار المجدول.' });
      resetQuizForm();
      await loadAllAdminData();
      onDataChanged();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'تعذر حفظ الاختبار.';
      setFeedback({ type: 'err', text: msg });
    } finally {
      setBusy(false);
    }
  };

  const cohortMap = new Map(cohorts.map((c) => [c.id, c.name]));

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-8 py-8 space-y-8">
      {/* Header & Quick Demo Seeder */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-[#064E3B]">لوحة إشراف أكاديمية زلفي</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
            إدارة الدفعات والمحاضرات والاختبارات
          </h1>
          <p className="text-sm text-slate-600">
            أنشئ الدفعات، حدد أيام نزول المحاضرات المسجلة والماتيريال، واضبط أوقات فتح وإغلاق الاختبارات.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={handleSeedDemo}
            className="inline-flex items-center gap-2 px-4 py-2.5 border border-slate-300 bg-white text-slate-800 text-xs font-medium rounded-lg hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
          >
            <Database className="w-4 h-4 text-[#064E3B]" />
            <span>إضافة منهج تجريبي جاهز</span>
          </button>
        </div>
      </section>

      {feedback && (
        <div
          className={`p-4 rounded-xl border text-sm ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-[#064E3B]'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Segmented Admin Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit max-w-full overflow-x-auto">
        <button
          type="button"
          onClick={() => setTab('cohorts')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
            tab === 'cohorts' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>الدفعات ({cohorts.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('lectures')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
            tab === 'lectures' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>المحاضرات والماتيريال ({lectures.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('quizzes')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
            tab === 'quizzes' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <CalendarClock className="w-4 h-4" />
          <span>الاختبارات ({quizzes.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('students')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
            tab === 'students' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <ClipboardCheck className="w-4 h-4" />
          <span>الطلبة والنتائج ({students.length})</span>
        </button>
        {isPrimaryAdmin && (
          <button
            type="button"
            onClick={() => setTab('admins')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
              tab === 'admins' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>المشرفون ({adminEmails.length + 1})</span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          جارٍ تحميل بيانات الأكاديمية...
        </div>
      ) : (
        <>
          {/* TAB 1: COHORTS */}
          {tab === 'cohorts' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <form
                onSubmit={handleSaveCohort}
                className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-bold text-slate-900">
                    {editingCohortId ? 'تعديل الدفعة' : 'إضافة دفعة جديدة'}
                  </h2>
                  {editingCohortId && (
                    <button
                      type="button"
                      onClick={resetCohortForm}
                      className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                    >
                      إلغاء التعديل
                    </button>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">اسم الدفعة</label>
                  <input
                    type="text"
                    value={cohortName}
                    onChange={(e) => setCohortName(e.target.value)}
                    placeholder="مثال: الدفعة الرابعة — العلوم الشرعية"
                    className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">الفصل / العام الدراسي</label>
                  <input
                    type="text"
                    value={cohortTerm}
                    onChange={(e) => setCohortTerm(e.target.value)}
                    className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">وصف الدفعة</label>
                  <textarea
                    rows={3}
                    value={cohortDesc}
                    onChange={(e) => setCohortDesc(e.target.value)}
                    placeholder="نبذة مختصرة عن منهج الدفعة"
                    className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>

                <div className="flex items-center gap-6 pt-1 text-xs font-medium text-slate-700">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cohortActive}
                      onChange={(e) => setCohortActive(e.target.checked)}
                    />
                    <span>دفعة نشطة (متاحة للتسجيل)</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cohortRequiresCode}
                      onChange={(e) => setCohortRequiresCode(e.target.checked)}
                    />
                    <span>تتطلب كود انضمام</span>
                  </label>
                </div>

                {cohortRequiresCode && (
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-slate-700">
                      كود الانضمام للدفعة {editingCohortId ? '(اتركه فارغاً للإبقاء على الكود الحالي)' : ''}
                    </label>
                    <input
                      type="text"
                      value={cohortCodePlain}
                      onChange={(e) => setCohortCodePlain(e.target.value)}
                      placeholder="مثال: ZULFI-404"
                      className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm font-mono"
                      required={!editingCohortId}
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 px-5 bg-[#064E3B] text-white text-sm font-medium rounded-lg hover:bg-[#053e2f] disabled:opacity-60 cursor-pointer"
                >
                  {editingCohortId ? 'حفظ التعديلات' : 'إنشاء الدفعة'}
                </button>
              </form>

              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
                {cohorts.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500">
                    لا توجد دفعات بعد. أضف دفعة جديدة أو اضغط على "إضافة منهج تجريبي جاهز".
                  </p>
                ) : (
                  cohorts.map((cohort) => (
                    <div key={cohort.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <span>{cohort.termLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span className={cohort.isActive ? 'text-[#064E3B] font-medium' : 'text-slate-400'}>
                            {cohort.isActive ? 'نشطة' : 'مؤرشفة'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{cohort.requiresCode ? 'بكود انضمام' : 'تسجيل مفتوح'}</span>
                        </div>
                        <h3 className="text-base font-bold text-slate-900">{cohort.name}</h3>
                        {cohort.description && (
                          <p className="text-xs text-slate-600">{cohort.description}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCohortId(cohort.id);
                            setCohortName(cohort.name);
                            setCohortDesc(cohort.description);
                            setCohortTerm(cohort.termLabel);
                            setCohortActive(cohort.isActive);
                            setCohortRequiresCode(cohort.requiresCode);
                            setCohortCodePlain('');
                          }}
                          className="p-2 border border-slate-200 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-50 cursor-pointer"
                          title="تعديل"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        {confirmDeleteId === cohort.id ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteCohort(cohort.id);
                              setConfirmDeleteId(null);
                              await loadAllAdminData();
                              onDataChanged();
                            }}
                            className="px-3 py-1.5 bg-red-600 text-white text-xs rounded-lg cursor-pointer"
                          >
                            تأكيد الحذف
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(cohort.id)}
                            className="p-2 border border-slate-200 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                            title="حذف"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 2: LECTURES & MATERIALS */}
          {tab === 'lectures' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <form
                onSubmit={handleSaveLecture}
                className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-bold text-slate-900">
                    {editingLectureId ? 'تعديل المحاضرة' : 'إضافة محاضرة مجدولة'}
                  </h2>
                  {editingLectureId && (
                    <button
                      type="button"
                      onClick={resetLectureForm}
                      className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                    >
                      إلغاء التعديل
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-slate-700">الدفعة</label>
                    <select
                      value={lecCohortId || cohorts[0]?.id || ''}
                      onChange={(e) => setLecCohortId(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm"
                    >
                      {cohorts.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-slate-700">المادة الشرعية</label>
                    <select
                      value={lecSubject}
                      onChange={(e) => setLecSubject(e.target.value as SubjectName)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm"
                    >
                      {SUBJECT_OPTIONS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">عنوان المحاضرة</label>
                  <input
                    type="text"
                    value={lecTitle}
                    onChange={(e) => setLecTitle(e.target.value)}
                    placeholder="مثال: شرح كتاب التوحيد — الدرس الأول"
                    className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-slate-700">اسم المحاضر</label>
                    <input
                      type="text"
                      value={lecLecturer}
                      onChange={(e) => setLecLecturer(e.target.value)}
                      placeholder="د. صالح التميمي"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-slate-700">الترتيب</label>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={lecOrder}
                      onChange={(e) => setLecOrder(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-slate-700">المدة (دقيقة)</label>
                    <input
                      type="number"
                      min={1}
                      max={600}
                      value={lecDuration}
                      onChange={(e) => setLecDuration(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-slate-700">موعد نزول المحاضرة</label>
                    <input
                      type="datetime-local"
                      value={lecReleaseLocal}
                      onChange={(e) => setLecReleaseLocal(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-slate-700">رابط الفيديو المسجل (اختياري)</label>
                    <input
                      type="url"
                      dir="ltr"
                      value={lecVideoUrl}
                      onChange={(e) => setLecVideoUrl(e.target.value)}
                      placeholder="https://youtube.com/watch?v=..."
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    رابط التسجيل الصوتي للمحاضرة (MP3 / Google Drive — للتشغيل والتحميل)
                  </label>
                  <input
                    type="url"
                    dir="ltr"
                    value={lecAudioUrl}
                    onChange={(e) => setLecAudioUrl(e.target.value)}
                    placeholder="https://.../lecture.mp3"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">ملخص المحاضرة</label>
                  <textarea
                    rows={3}
                    value={lecSummary}
                    onChange={(e) => setLecSummary(e.target.value)}
                    placeholder="أبرز المحاور والفوائد العلمية في المحاضرة"
                    className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>

                {/* Materials Attachment List */}
                <div className="space-y-3 pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-800">الماتيريال والمرفقات</span>
                    <button
                      type="button"
                      onClick={() =>
                        setLecMaterials((prev) =>
                          prev.length < 10 ? [...prev, { title: '', type: 'pdf', url: '' }] : prev
                        )
                      }
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#064E3B] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إضافة مرفق</span>
                    </button>
                  </div>

                  {lecMaterials.map((mat, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        value={mat.title}
                        onChange={(e) =>
                          setLecMaterials((prev) =>
                            prev.map((m, i) => (i === idx ? { ...m, title: e.target.value } : m))
                          )
                        }
                        placeholder="اسم المرفق"
                        className="col-span-5 px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                      />
                      <select
                        value={mat.type}
                        onChange={(e) =>
                          setLecMaterials((prev) =>
                            prev.map((m, i) =>
                              i === idx ? { ...m, type: e.target.value as MaterialType } : m
                            )
                          )
                        }
                        className="col-span-2 px-2 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
                      >
                        <option value="pdf">PDF</option>
                        <option value="slides">عرض</option>
                        <option value="audio">صوت</option>
                        <option value="notes">ملاحظات</option>
                      </select>
                      <input
                        type="url"
                        dir="ltr"
                        value={mat.url}
                        onChange={(e) =>
                          setLecMaterials((prev) =>
                            prev.map((m, i) => (i === idx ? { ...m, url: e.target.value } : m))
                          )
                        }
                        placeholder="https://..."
                        className="col-span-4 px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setLecMaterials((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="col-span-1 text-red-600 text-xs flex justify-center cursor-pointer"
                        title="حذف المرفق"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={lecPublished}
                    onChange={(e) => setLecPublished(e.target.checked)}
                  />
                  <span>نشر المحاضرة لطلبة الدفعة (ستظهر حسب موعد النزول)</span>
                </label>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 px-5 bg-[#064E3B] text-white text-sm font-medium rounded-lg hover:bg-[#053e2f] disabled:opacity-60 cursor-pointer"
                >
                  {editingLectureId ? 'حفظ تعديلات المحاضرة' : 'حفظ المحاضرة والماتيريال'}
                </button>
              </form>

              <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
                {lectures.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500">لا توجد محاضرات مضافة بعد.</p>
                ) : (
                  lectures.map((lec) => (
                    <div key={lec.id} className="p-5 flex items-start justify-between gap-4">
                      <div className="space-y-1">
                        <p className="text-xs text-slate-500 tabular-nums">
                          {cohortMap.get(lec.cohortId) || lec.cohortId} · {lec.subject} · {lec.materials.length} مرفقات
                        </p>
                        <h3 className="text-sm font-bold text-slate-900">{lec.title}</h3>
                        <p className="text-xs text-slate-600 tabular-nums">
                          موعد النزول: {formatArabicDateShort(lec.releaseAt)} · {lec.lecturerName}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingLectureId(lec.id);
                            setLecCohortId(lec.cohortId);
                            setLecTitle(lec.title);
                            setLecSubject(lec.subject);
                            setLecLecturer(lec.lecturerName);
                            setLecOrder(lec.orderIndex);
                            setLecReleaseLocal(toLocalDateTimeInput(lec.releaseAt));
                            setLecDuration(lec.durationMinutes);
                            setLecVideoUrl(lec.videoUrl);
                            setLecAudioUrl(lec.audioUrl || '');
                            setLecSummary(lec.summary);
                            setLecPublished(lec.isPublished);
                            setLecMaterials(
                              lec.materials.length > 0
                                ? lec.materials
                                : [{ title: '', type: 'pdf', url: '' }]
                            );
                          }}
                          className="p-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        {confirmDeleteId === lec.id ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteLecture(lec.id);
                              setConfirmDeleteId(null);
                              await loadAllAdminData();
                              onDataChanged();
                            }}
                            className="px-3 py-1.5 bg-red-600 text-white text-xs rounded-lg cursor-pointer"
                          >
                            تأكيد
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(lec.id)}
                            className="p-2 border border-slate-200 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 3: QUIZZES */}
          {tab === 'quizzes' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <form
                onSubmit={handleSaveQuiz}
                className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-bold text-slate-900">
                    {editingQuizId ? 'تعديل الاختبار' : 'إضافة اختبار لمحاضرة'}
                  </h2>
                  {editingQuizId && (
                    <button
                      type="button"
                      onClick={resetQuizForm}
                      className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                    >
                      إلغاء التعديل
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-slate-700">الدفعة</label>
                    <select
                      value={quizCohortId || cohorts[0]?.id || ''}
                      onChange={(e) => {
                        setQuizCohortId(e.target.value);
                        const firstLec = lectures.find((l) => l.cohortId === e.target.value);
                        if (firstLec) setQuizLectureId(firstLec.id);
                      }}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm"
                    >
                      {cohorts.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-slate-700">المحاضرة المرتبطة</label>
                    <select
                      value={quizLectureId}
                      onChange={(e) => setQuizLectureId(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm"
                    >
                      {lectures
                        .filter((l) => l.cohortId === (quizCohortId || cohorts[0]?.id))
                        .map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.title}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">عنوان الاختبار</label>
                  <input
                    type="text"
                    value={quizTitle}
                    onChange={(e) => setQuizTitle(e.target.value)}
                    placeholder="مثال: اختبار المحاضرة الأولى"
                    className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-slate-700">موعد فتح الاختبار</label>
                    <input
                      type="datetime-local"
                      value={quizOpenLocal}
                      onChange={(e) => setQuizOpenLocal(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-slate-700">موعد إغلاق الاختبار</label>
                    <input
                      type="datetime-local"
                      value={quizCloseLocal}
                      onChange={(e) => setQuizCloseLocal(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-slate-700">مدة الحل (دقيقة)</label>
                    <input
                      type="number"
                      min={1}
                      max={300}
                      value={quizDuration}
                      onChange={(e) => setQuizDuration(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-slate-700">درجة النجاح (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={quizPassing}
                      onChange={(e) => setQuizPassing(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm tabular-nums"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">تعليمات الاختبار</label>
                  <input
                    type="text"
                    value={quizInstructions}
                    onChange={(e) => setQuizInstructions(e.target.value)}
                    className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>

                {/* Questions Builder */}
                <div className="space-y-4 pt-3 border-t border-slate-100">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-800">
                      أسئلة الاختبار ({quizQuestions.length})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setQuizQuestions((prev) =>
                          prev.length < 25
                            ? [...prev, { prompt: '', options: ['', '', '', ''], correctIndex: 0 }]
                            : prev
                        )
                      }
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#064E3B] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إضافة سؤال</span>
                    </button>
                  </div>

                  {quizQuestions.map((q, qIdx) => (
                    <div key={qIdx} className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#064E3B] tabular-nums">
                          سؤال {qIdx + 1}
                        </span>
                        {quizQuestions.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setQuizQuestions((prev) => prev.filter((_, i) => i !== qIdx))
                            }
                            className="text-xs text-red-600 cursor-pointer"
                          >
                            حذف السؤال
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        value={q.prompt}
                        onChange={(e) =>
                          setQuizQuestions((prev) =>
                            prev.map((item, i) =>
                              i === qIdx ? { ...item, prompt: e.target.value } : item
                            )
                          )
                        }
                        placeholder="نص السؤال"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                        required
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {q.options.map((opt, optIdx) => (
                          <div key={optIdx} className="flex items-center gap-2">
                            <input
                              type="radio"
                              name={`correct-${qIdx}`}
                              checked={q.correctIndex === optIdx}
                              onChange={() =>
                                setQuizQuestions((prev) =>
                                  prev.map((item, i) =>
                                    i === qIdx ? { ...item, correctIndex: optIdx } : item
                                  )
                                )
                              }
                              title="تحديد كإجابة صحيحة"
                            />
                            <input
                              type="text"
                              value={opt}
                              onChange={(e) =>
                                setQuizQuestions((prev) =>
                                  prev.map((item, i) =>
                                    i === qIdx
                                      ? {
                                          ...item,
                                          options: item.options.map((o, oi) =>
                                            oi === optIdx ? e.target.value : o
                                          ),
                                        }
                                      : item
                                  )
                                )
                              }
                              placeholder={`الخيار ${optIdx + 1}`}
                              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={quizPublished}
                    onChange={(e) => setQuizPublished(e.target.checked)}
                  />
                  <span>نشر الاختبار وفق مواعيد الفتح والإغلاق</span>
                </label>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 px-5 bg-[#064E3B] text-white text-sm font-medium rounded-lg hover:bg-[#053e2f] disabled:opacity-60 cursor-pointer"
                >
                  {editingQuizId ? 'حفظ تعديلات الاختبار' : 'اعتماد ونشر الاختبار'}
                </button>
              </form>

              <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
                {quizzes.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500">لا توجد اختبارات مضافة بعد.</p>
                ) : (
                  quizzes.map((q) => (
                    <div key={q.id} className="p-5 flex items-start justify-between gap-4">
                      <div className="space-y-1">
                        <p className="text-xs text-slate-500 tabular-nums">
                          {cohortMap.get(q.cohortId) || q.cohortId} · {q.questions.length} أسئلة
                        </p>
                        <h3 className="text-sm font-bold text-slate-900">{q.title}</h3>
                        <p className="text-xs text-slate-600 tabular-nums">
                          يفتح: {formatArabicDateShort(q.openAt)} — يغلق: {formatArabicDateShort(q.closeAt)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingQuizId(q.id);
                            setQuizCohortId(q.cohortId);
                            setQuizLectureId(q.lectureId);
                            setQuizTitle(q.title);
                            setQuizInstructions(q.instructions);
                            setQuizOpenLocal(toLocalDateTimeInput(q.openAt));
                            setQuizCloseLocal(toLocalDateTimeInput(q.closeAt));
                            setQuizDuration(q.durationMinutes);
                            setQuizPassing(q.passingScore);
                            setQuizPublished(q.isPublished);
                            setQuizQuestions(q.questions);
                          }}
                          className="p-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        {confirmDeleteId === q.id ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteQuiz(q.id);
                              setConfirmDeleteId(null);
                              await loadAllAdminData();
                              onDataChanged();
                            }}
                            className="px-3 py-1.5 bg-red-600 text-white text-xs rounded-lg cursor-pointer"
                          >
                            تأكيد
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(q.id)}
                            className="p-2 border border-slate-200 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 4: STUDENTS & SUBMISSIONS */}
          {tab === 'students' && (
            <div className="space-y-8">
              <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                  <h2 className="text-lg font-bold text-slate-900">الطلبة المسجلون</h2>
                  <span className="text-xs text-slate-500 tabular-nums">{students.length} طالب</span>
                </div>
                {students.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500">لا يوجد طلبة مسجلون بعد.</p>
                ) : (
                  <table className="w-full text-right text-sm">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                      <tr>
                        <th className="py-3 px-5 font-semibold">الاسم</th>
                        <th className="py-3 px-5 font-semibold">البريد (Gmail)</th>
                        <th className="py-3 px-5 font-semibold">الدفعة</th>
                        <th className="py-3 px-5 font-semibold">الحالة</th>
                        <th className="py-3 px-5 font-semibold">إجراء</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {students.map((st) => (
                        <tr key={st.id}>
                          <td className="py-3.5 px-5 font-medium text-slate-900">{st.fullName}</td>
                          <td className="py-3.5 px-5 font-mono text-xs text-slate-600" dir="ltr">
                            {st.email}
                          </td>
                          <td className="py-3.5 px-5 text-slate-700">{st.cohortName}</td>
                          <td className="py-3.5 px-5">
                            <span
                              className={`text-xs font-medium ${
                                st.status === 'active' ? 'text-[#064E3B]' : 'text-red-700'
                              }`}
                            >
                              {st.status === 'active' ? 'نشط' : 'موقوف'}
                            </span>
                          </td>
                          <td className="py-3.5 px-5">
                            <button
                              type="button"
                              onClick={async () => {
                                await updateStudentStatus(
                                  st.id,
                                  st.status === 'active' ? 'suspended' : 'active'
                                );
                                await loadAllAdminData();
                              }}
                              className="text-xs font-medium text-slate-700 hover:text-[#064E3B] underline cursor-pointer"
                            >
                              {st.status === 'active' ? 'إيقاف مؤقت' : 'تفعيل الحساب'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                  <h2 className="text-lg font-bold text-slate-900">نتائج تسليم الاختبارات</h2>
                  <span className="text-xs text-slate-500 tabular-nums">{submissions.length} تسليم</span>
                </div>
                {submissions.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500">لا توجد نتائج اختبارات بعد.</p>
                ) : (
                  <table className="w-full text-right text-sm">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                      <tr>
                        <th className="py-3 px-5 font-semibold">الطالب</th>
                        <th className="py-3 px-5 font-semibold">الدفعة</th>
                        <th className="py-3 px-5 font-semibold">الاختبار</th>
                        <th className="py-3 px-5 font-semibold">الدرجة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {submissions.map((sub) => {
                        const quiz = quizzes.find((q) => q.id === sub.quizId);
                        return (
                          <tr key={sub.id}>
                            <td className="py-3.5 px-5 font-medium text-slate-900">
                              {sub.studentName}
                            </td>
                            <td className="py-3.5 px-5 text-slate-600">
                              {cohortMap.get(sub.cohortId) || sub.cohortId}
                            </td>
                            <td className="py-3.5 px-5 text-slate-700">
                              {quiz?.title || sub.quizId}
                            </td>
                            <td className="py-3.5 px-5 tabular-nums font-bold text-[#064E3B]">
                              <span className="inline-flex items-center gap-1.5">
                                <CheckCircle2 className="w-4 h-4" />
                                <span>
                                  {sub.score}% ({sub.correctCount}/{sub.totalQuestions})
                                </span>
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* TAB 5: ALLOWED ADMIN EMAILS (PRIMARY ADMIN ONLY) */}
          {tab === 'admins' && isPrimaryAdmin && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const emailVal = newAdminEmail.trim().toLowerCase();
                  if (!emailVal || !emailVal.includes('@')) return;
                  setBusy(true);
                  setFeedback(null);
                  try {
                    await addAdminEmail(emailVal, newAdminNote);
                    setNewAdminEmail('');
                    setNewAdminNote('');
                    setFeedback({ type: 'ok', text: `تم السماح للبريد ${emailVal} بالدخول كمشرف.` });
                    await loadAllAdminData();
                  } catch {
                    setFeedback({ type: 'err', text: 'تعذر إضافة البريد. تأكد من صحة صيغة البريد الإلكتروني.' });
                  } finally {
                    setBusy(false);
                  }
                }}
                className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
              >
                <h2 className="text-xl font-bold text-slate-900">إضافة مشرف جديد بالبريد</h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  فقط المشرف الأساسي والبريد المضاف في هذه القائمة يُسمح لهم بالدخول إلى لوحة إدارة الأكاديمية.
                </p>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">البريد الإلكتروني (Gmail)</label>
                  <input
                    type="email"
                    dir="ltr"
                    value={newAdminEmail}
                    onChange={(e) => setNewAdminEmail(e.target.value)}
                    placeholder="supervisor@gmail.com"
                    className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">الصفة / الملاحظة (اختياري)</label>
                  <input
                    type="text"
                    value={newAdminNote}
                    onChange={(e) => setNewAdminNote(e.target.value)}
                    placeholder="مثال: مشرف الدفعة الثانية"
                    className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 px-5 bg-[#064E3B] text-white text-sm font-medium rounded-lg hover:bg-[#053e2f] disabled:opacity-60 cursor-pointer"
                >
                  إضافة إلى قائمة المشرفين
                </button>
              </form>

              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
                <div className="p-5 flex items-center justify-between gap-4">
                  <div className="space-y-0.5">
                    <p className="text-xs font-medium text-[#064E3B]">المشرف الأساسي (دائم)</p>
                    <p className="text-sm font-mono text-slate-900" dir="ltr">
                      {BOOTSTRAPPED_ADMIN_EMAIL}
                    </p>
                  </div>
                  <span className="text-xs text-slate-500">صلاحية كاملة</span>
                </div>

                {adminEmails.length === 0 ? (
                  <p className="p-6 text-sm text-slate-500">
                    لا توجد إيميلات إضافية مضافة حالياً غير البريد الأساسي.
                  </p>
                ) : (
                  adminEmails.map((entry) => (
                    <div key={entry.id} className="p-5 flex items-center justify-between gap-4">
                      <div className="space-y-0.5">
                        <p className="text-sm font-mono text-slate-900" dir="ltr">
                          {entry.email}
                        </p>
                        {entry.note && <p className="text-xs text-slate-500">{entry.note}</p>}
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await removeAdminEmail(entry.email);
                          await loadAllAdminData();
                        }}
                        className="p-2 border border-slate-200 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                        title="إزالة الصلاحية"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </>
      )}
    </main>
  );
}
