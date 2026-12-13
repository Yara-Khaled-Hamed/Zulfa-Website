import { useEffect, useState } from 'react';
import {
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Headphones,
  Lock,
  Play,
} from 'lucide-react';
import {
  formatArabicDateShort,
  formatRemainingTime,
  getAudioUrlInfo,
  getLectureAvailability,
  getMaterialTypeLabel,
  getPdfUrlInfo,
  getQuizWindowState,
} from '../lib/scheduleUtils';
import { LectureViewer } from './LectureViewer';
import { PdfViewerModal } from './PdfViewerModal';
import { QuizRunner } from './QuizRunner';
import type { ActiveSection } from './Navbar';
import {
  SUBJECT_OPTIONS,
  type Lecture,
  type Quiz,
  type QuizSubmission,
  type StudentProfile,
} from '../types/academy';

interface StudentDashboardProps {
  student: StudentProfile;
  lectures: Lecture[];
  quizzes: Quiz[];
  submissions: QuizSubmission[];
  activeSection: Exclude<ActiveSection, 'admin'>;
  onNavigate: (section: ActiveSection) => void;
  onSubmissionAdded: (sub: QuizSubmission) => void;
}

export function StudentDashboard({
  student,
  lectures,
  quizzes,
  submissions,
  activeSection,
  onNavigate,
  onSubmissionAdded,
}: StudentDashboardProps) {
  const [selectedSubject, setSelectedSubject] = useState<string>('الكل');
  const [selectedLectureId, setSelectedLectureId] = useState<string | null>(null);
  const [selectedQuizId, setSelectedQuizId] = useState<string | null>(null);
  const [pdfPreview, setPdfPreview] = useState<{ title: string; url: string } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  if (student.status === 'suspended') {
    return (
      <main className="max-w-3xl mx-auto px-4 py-16">
        <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-3 text-center">
          <Lock className="w-8 h-8 text-red-700 mx-auto" />
          <h1 className="text-2xl font-bold text-slate-900">الحساب موقوف مؤقتاً</h1>
          <p className="text-sm text-slate-600">
            حسابك في {student.cohortName} موقوف حالياً من قبل إدارة الأكاديمية. يرجى التواصل مع المشرف.
          </p>
        </div>
      </main>
    );
  }

  const submissionByQuizId = new Map<string, QuizSubmission>();
  submissions.forEach((s) => submissionByQuizId.set(s.quizId, s));

  const quizByLectureId = new Map<string, Quiz>();
  quizzes.forEach((q) => quizByLectureId.set(q.lectureId, q));

  const selectedLecture = selectedLectureId
    ? lectures.find((l) => l.id === selectedLectureId) || null
    : null;
  const selectedQuiz = selectedQuizId
    ? quizzes.find((q) => q.id === selectedQuizId) || null
    : null;

  if (selectedQuiz) {
    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-8 py-8">
        <QuizRunner
          quiz={selectedQuiz}
          student={student}
          existingSubmission={submissionByQuizId.get(selectedQuiz.id)}
          nowMs={nowMs}
          onBack={() => setSelectedQuizId(null)}
          onSubmitted={(sub) => onSubmissionAdded(sub)}
        />
      </main>
    );
  }

  if (selectedLecture) {
    const linkedQuiz = quizByLectureId.get(selectedLecture.id);
    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-8 py-8">
        <LectureViewer
          lecture={selectedLecture}
          linkedQuiz={linkedQuiz}
          submission={linkedQuiz ? submissionByQuizId.get(linkedQuiz.id) : undefined}
          nowMs={nowMs}
          onBack={() => setSelectedLectureId(null)}
          onOpenQuiz={(q) => {
            setSelectedLectureId(null);
            setSelectedQuizId(q.id);
          }}
        />
      </main>
    );
  }

  const releasedLectures = lectures.filter(
    (l) => getLectureAvailability(l, nowMs) === 'released'
  );
  const openQuizzesCount = quizzes.filter(
    (q) => getQuizWindowState(q, nowMs) === 'open' && !submissionByQuizId.has(q.id)
  ).length;
  const avgScore =
    submissions.length > 0
      ? Math.round(submissions.reduce((sum, s) => sum + s.score, 0) / submissions.length)
      : 0;

  const filteredLectures =
    selectedSubject === 'الكل'
      ? lectures
      : lectures.filter((l) => l.subject === selectedSubject);

  const releasedMaterialsList = releasedLectures.flatMap((lec) => {
    const items = lec.materials.map((mat, idx) => ({
      ...mat,
      lectureId: lec.id,
      lectureTitle: lec.title,
      subject: lec.subject,
      key: `${lec.id}-${idx}`,
    }));
    const lecAudio = lec.audioUrl?.trim();
    if (lecAudio && !lec.materials.some((m) => m.url.trim() === lecAudio)) {
      items.unshift({
        title: `التسجيل الصوتي: ${lec.title}`,
        type: 'audio',
        url: lecAudio,
        lectureId: lec.id,
        lectureTitle: lec.title,
        subject: lec.subject,
        key: `${lec.id}-audio`,
      });
    }
    return items;
  });

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-8 py-8 space-y-8">
      {/* Student Cohort Header & Metrics Row */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-[#064E3B]">
            {student.cohortName} · {student.email}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
            أهلاً بك يا {student.fullName}
          </h1>
          <p className="text-sm text-slate-600">
            هنا تجد محاضرات دفعتك حسب جدول النزول، والماتيريال العلمية، ومواعيد الاختبارات.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-6 border-t lg:border-t-0 lg:border-r border-slate-200 pt-4 lg:pt-0 lg:pr-8 shrink-0">
          <div>
            <p className="text-xs text-slate-500">المحاضرات المتاحة</p>
            <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
              {releasedLectures.length} / {lectures.length}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">اختبارات متاحة</p>
            <p className="text-2xl font-bold text-[#064E3B] tabular-nums mt-1">
              {openQuizzesCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">متوسط الدرجات</p>
            <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
              {submissions.length > 0 ? `${avgScore}%` : '—'}
            </p>
          </div>
        </div>
      </section>

      {/* SECTION 1: LECTURES */}
      {activeSection === 'lectures' && (
        <section className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-2xl font-bold text-slate-900">جدول المحاضرات المسجلة</h2>

            {/* Interactive Subject Filter Bar */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full">
              {['الكل', ...SUBJECT_OPTIONS].map((subj) => (
                <button
                  key={subj}
                  type="button"
                  onClick={() => setSelectedSubject(subj)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    selectedSubject === subj
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {subj}
                </button>
              ))}
            </div>
          </div>

          {filteredLectures.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
              <BookOpen className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-slate-700 font-medium">لا توجد محاضرات منشورة في هذا التصنيف حالياً.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {filteredLectures.map((lecture) => {
                const availability = getLectureAvailability(lecture, nowMs);
                const isReleased = availability === 'released';
                const linkedQuiz = quizByLectureId.get(lecture.id);
                const quizSub = linkedQuiz ? submissionByQuizId.get(linkedQuiz.id) : undefined;
                const quizState = linkedQuiz ? getQuizWindowState(linkedQuiz, nowMs) : null;

                return (
                  <article
                    key={lecture.id}
                    className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-3 text-xs text-slate-500 tabular-nums">
                        <span>
                          {lecture.subject} · {lecture.durationMinutes} دقيقة · {lecture.materials.length} مرفقات
                        </span>
                        {isReleased ? (
                          <span className="inline-flex items-center gap-1 text-[#064E3B] font-medium shrink-0">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>متاحة الآن</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-700 font-medium shrink-0">
                            <Lock className="w-3.5 h-3.5" />
                            <span>تُفتح قريباً</span>
                          </span>
                        )}
                      </div>

                      <h3 className="text-xl font-bold text-slate-900 leading-snug">
                        {lecture.title}
                      </h3>

                      <p className="text-xs text-slate-500">
                        المحاضر: {lecture.lecturerName}
                      </p>

                      <p className="text-sm text-slate-600 line-clamp-2 leading-relaxed">
                        {lecture.summary}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs text-slate-500 tabular-nums">
                        {isReleased
                          ? `نزلت في: ${formatArabicDateShort(lecture.releaseAt)}`
                          : `موعد النزول: ${formatArabicDateShort(lecture.releaseAt)}`}
                      </span>

                      <div className="flex items-center gap-2">
                        {isReleased ? (
                          <button
                            type="button"
                            onClick={() => setSelectedLectureId(lecture.id)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#064E3B] text-white text-xs font-medium rounded-lg hover:bg-[#053e2f] transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>مشاهدة المحاضرة والماتيريال</span>
                          </button>
                        ) : (
                          <span className="text-xs text-amber-700 font-medium">
                            محجوبة حتى موعد النزول
                          </span>
                        )}

                        {isReleased && linkedQuiz && (
                          <button
                            type="button"
                            onClick={() => setSelectedQuizId(linkedQuiz.id)}
                            className="px-3 py-2 border border-slate-300 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            {quizSub
                              ? `الاختبار (${quizSub.score}%)`
                              : quizState === 'open'
                              ? 'بدء الاختبار'
                              : 'حالة الاختبار'}
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* SECTION 2: QUIZZES */}
      {activeSection === 'quizzes' && (
        <section className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-2xl font-bold text-slate-900">الاختبارات الدورية والمواعيد</h2>
            <p className="text-xs text-slate-500">
              يُفتح كل اختبار في يومه المحدد ويُغلق تلقائياً عند انتهاء المهلة
            </p>
          </div>

          {quizzes.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
              <ClipboardCheck className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-slate-700 font-medium">لا توجد اختبارات مجدولة لدفعتك حالياً.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {quizzes.map((quiz) => {
                const state = getQuizWindowState(quiz, nowMs);
                const sub = submissionByQuizId.get(quiz.id);
                const openMs = quiz.openTimestamp
                  ? quiz.openTimestamp.toMillis()
                  : Date.parse(quiz.openAt);
                const closeMs = quiz.closeTimestamp
                  ? quiz.closeTimestamp.toMillis()
                  : Date.parse(quiz.closeAt);

                return (
                  <article
                    key={quiz.id}
                    className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-3 text-xs tabular-nums">
                        <span className="text-slate-500">
                          {quiz.questions.length} أسئلة · {quiz.durationMinutes} دقيقة
                        </span>
                        {sub ? (
                          <span className="inline-flex items-center gap-1 text-[#064E3B] font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>تم التسليم ({sub.score}%)</span>
                          </span>
                        ) : state === 'open' ? (
                          <span className="inline-flex items-center gap-1 text-[#064E3B] font-semibold">
                            <CalendarClock className="w-3.5 h-3.5" />
                            <span>متاح الآن</span>
                          </span>
                        ) : state === 'upcoming' ? (
                          <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                            <Lock className="w-3.5 h-3.5" />
                            <span>لم يفتح بعد</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-red-700 font-medium">
                            <Lock className="w-3.5 h-3.5" />
                            <span>مغلق</span>
                          </span>
                        )}
                      </div>

                      <h3 className="text-xl font-bold text-slate-900">{quiz.title}</h3>
                      <p className="text-xs text-slate-500">{quiz.lectureTitle}</p>

                      <div className="text-xs text-slate-600 space-y-1 tabular-nums pt-1">
                        <p>يفتح: {formatArabicDateShort(quiz.openAt)}</p>
                        <p>يغلق: {formatArabicDateShort(quiz.closeAt)}</p>
                        {!sub && state === 'open' && (
                          <p className="text-[#064E3B] font-medium">
                            متبقي على الإغلاق: {formatRemainingTime(closeMs, nowMs)}
                          </p>
                        )}
                        {!sub && state === 'upcoming' && (
                          <p className="text-amber-700 font-medium">
                            يفتح بعد: {formatRemainingTime(openMs, nowMs)}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="pt-4 border-t border-slate-100 flex items-center justify-end">
                      {sub ? (
                        <button
                          type="button"
                          onClick={() => setSelectedQuizId(quiz.id)}
                          className="px-4 py-2 border border-slate-300 text-slate-800 text-xs font-medium rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                        >
                          عرض الدرجة ومراجعة الإجابات
                        </button>
                      ) : state === 'open' ? (
                        <button
                          type="button"
                          onClick={() => setSelectedQuizId(quiz.id)}
                          className="px-5 py-2 bg-[#064E3B] text-white text-xs font-medium rounded-lg hover:bg-[#053e2f] transition-colors cursor-pointer"
                        >
                          دخول الاختبار
                        </button>
                      ) : (
                        <span className="text-xs text-slate-500">
                          {state === 'upcoming' ? 'انتظر موعد الفتح' : 'انتهت فترة التقديم'}
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* SECTION 3: MATERIALS LIBRARY */}
      {activeSection === 'materials' && (
        <section className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-2xl font-bold text-slate-900">مكتبة الماتيريال والمذكرات</h2>
            <p className="text-xs text-slate-500">
              جميع المرفقات العلمية الخاصة بالمحاضرات التي حان موعد نزولها
            </p>
          </div>

          {releasedMaterialsList.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
              <FileText className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-slate-700 font-medium">لا توجد ملفات ماتيريال متاحة حالياً.</p>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
              {releasedMaterialsList.map((item) => {
                const audioInfo = item.type === 'audio' ? getAudioUrlInfo(item.url) : null;
                const pdfInfo = item.type === 'pdf' ? getPdfUrlInfo(item.url) : null;

                return (
                  <div
                    key={item.key}
                    className="p-5 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <span>{item.subject}</span>
                          <span aria-hidden="true">·</span>
                          <span>{getMaterialTypeLabel(item.type)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate max-w-xs">{item.lectureTitle}</span>
                        </div>
                        <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                          {item.type === 'audio' ? (
                            <Headphones className="w-4 h-4 text-[#064E3B] shrink-0" />
                          ) : (
                            <FileText className="w-4 h-4 text-[#064E3B] shrink-0" />
                          )}
                          <span>{item.title}</span>
                        </h3>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onNavigate('lectures');
                            setSelectedLectureId(item.lectureId);
                          }}
                          className="px-3.5 py-2 border border-slate-200 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50 cursor-pointer"
                        >
                          ملخص المحاضرة
                        </button>

                        {pdfInfo ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setPdfPreview({ title: item.title, url: item.url })}
                              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#064E3B] text-white text-xs font-medium rounded-lg hover:bg-[#053e2f] cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>عرض PDF</span>
                            </button>
                            <a
                              href={pdfInfo.downloadUrl}
                              download
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>تحميل</span>
                            </a>
                          </>
                        ) : audioInfo ? (
                          <a
                            href={audioInfo.downloadUrl}
                            download
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#064E3B] text-white text-xs font-medium rounded-lg hover:bg-[#053e2f]"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>تحميل الصوت</span>
                          </a>
                        ) : (
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#064E3B] text-white text-xs font-medium rounded-lg hover:bg-[#053e2f]"
                          >
                            <span>فتح المرفق</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </div>

                    {audioInfo && (
                      audioInfo.isDriveIframe ? (
                        <iframe
                          src={audioInfo.drivePreviewUrl}
                          title={item.title}
                          className="w-full h-20 rounded-lg border border-slate-200 bg-slate-50"
                          allow="autoplay"
                        />
                      ) : (
                        <audio
                          controls
                          preload="metadata"
                          src={audioInfo.streamUrl}
                          className="w-full"
                        />
                      )
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* SECTION 4: STUDENT GRADES */}
      {activeSection === 'grades' && (
        <section className="space-y-6">
          <h2 className="text-2xl font-bold text-slate-900">سجل الدرجات والاختبارات المنجزة</h2>

          {submissions.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
              <CheckCircle2 className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-slate-700 font-medium">لم تقم بتسليم أي اختبار بعد.</p>
              <button
                type="button"
                onClick={() => onNavigate('quizzes')}
                className="px-4 py-2 bg-[#064E3B] text-white text-xs font-medium rounded-lg hover:bg-[#053e2f] cursor-pointer"
              >
                استعراض الاختبارات المتاحة
              </button>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="py-3.5 px-5 font-semibold">الاختبار</th>
                    <th className="py-3.5 px-5 font-semibold">الإجابات الصحيحة</th>
                    <th className="py-3.5 px-5 font-semibold">النسبة</th>
                    <th className="py-3.5 px-5 font-semibold">التقييم</th>
                    <th className="py-3.5 px-5 font-semibold">المراجعة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {submissions.map((sub) => {
                    const quiz = quizzes.find((q) => q.id === sub.quizId);
                    const passed = quiz ? sub.score >= quiz.passingScore : sub.score >= 60;
                    return (
                      <tr key={sub.id} className="hover:bg-slate-50/70">
                        <td className="py-4 px-5 font-medium text-slate-900">
                          {quiz?.title || sub.quizId}
                        </td>
                        <td className="py-4 px-5 tabular-nums text-slate-700">
                          {sub.correctCount} / {sub.totalQuestions}
                        </td>
                        <td className="py-4 px-5 tabular-nums font-bold text-slate-900">
                          {sub.score}%
                        </td>
                        <td className="py-4 px-5">
                          <span
                            className={`text-xs font-medium ${
                              passed ? 'text-[#064E3B]' : 'text-amber-700'
                            }`}
                          >
                            {passed ? 'ناجح' : 'يحتاج مراجعة'}
                          </span>
                        </td>
                        <td className="py-4 px-5">
                          {quiz && (
                            <button
                              type="button"
                              onClick={() => setSelectedQuizId(quiz.id)}
                              className="text-xs font-medium text-[#064E3B] hover:underline cursor-pointer"
                            >
                              مراجعة الأسئلة
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {pdfPreview && (
        <PdfViewerModal
          title={pdfPreview.title}
          url={pdfPreview.url}
          onClose={() => setPdfPreview(null)}
        />
      )}
    </main>
  );
}
