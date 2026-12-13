import { useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Lock,
  PlayCircle,
} from 'lucide-react';
import {
  formatArabicDateTime,
  getEmbedVideoInfo,
  getMaterialTypeLabel,
  getPdfUrlInfo,
  getQuizWindowState,
} from '../lib/scheduleUtils';
import { AudioRecordingPlayer } from './AudioRecordingPlayer';
import { PdfViewerModal } from './PdfViewerModal';
import type { Lecture, Quiz, QuizSubmission } from '../types/academy';

interface LectureViewerProps {
  lecture: Lecture;
  linkedQuiz?: Quiz;
  submission?: QuizSubmission;
  nowMs: number;
  onBack: () => void;
  onOpenQuiz: (quiz: Quiz) => void;
}

export function LectureViewer({
  lecture,
  linkedQuiz,
  submission,
  nowMs,
  onBack,
  onOpenQuiz,
}: LectureViewerProps) {
  const [pdfPreview, setPdfPreview] = useState<{ title: string; url: string } | null>(null);

  const video = getEmbedVideoInfo(lecture.videoUrl);
  const hasVideo = Boolean(lecture.videoUrl && lecture.videoUrl.trim());
  const hasAudio = Boolean(lecture.audioUrl && lecture.audioUrl.trim());
  const quizState = linkedQuiz ? getQuizWindowState(linkedQuiz, nowMs) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
          <span>العودة إلى قائمة المحاضرات</span>
        </button>

        <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2 tabular-nums">
          <span>{lecture.subject}</span>
          <span aria-hidden="true">·</span>
          <span>{lecture.lecturerName}</span>
          <span aria-hidden="true">·</span>
          <span>{lecture.durationMinutes} دقيقة</span>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Primary Video, Audio & Summary Column */}
          <div className="lg:col-span-8 p-6 sm:p-8 space-y-6 border-b lg:border-b-0 lg:border-l border-slate-200">
            <div className="space-y-2">
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 text-balance">
                {lecture.title}
              </h1>
              <p className="text-xs text-slate-500 tabular-nums">
                تاريخ النزول: {formatArabicDateTime(lecture.releaseAt)}
              </p>
            </div>

            {/* Video Player (shown only when videoUrl exists, or fallback message if neither video nor audio) */}
            {(hasVideo || !hasAudio) && (
              video.kind === 'telegram-embed' && video.src ? (
                <div className="border border-slate-200 rounded-lg p-4 bg-slate-50 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800">تسجيل المحاضرة عبر تليجرام</span>
                    <a
                      href={video.openUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#064E3B] hover:underline"
                    >
                      <span>فتح في تليجرام</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                  <iframe
                    src={video.src}
                    title={lecture.title}
                    className="w-full h-80 rounded-md border border-slate-200 bg-white"
                  />
                </div>
              ) : (
                <div className="aspect-video w-full rounded-lg overflow-hidden bg-slate-900 border border-slate-200">
                  {video.kind === 'iframe' && video.src ? (
                    <iframe
                      src={video.src}
                      title={lecture.title}
                      className="w-full h-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  ) : video.kind === 'video' && video.src ? (
                    <video src={video.src} controls className="w-full h-full" />
                  ) : video.src ? (
                    <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-white space-y-4">
                      <PlayCircle className="w-12 h-12 text-emerald-300" />
                      <p className="text-sm text-slate-200">
                        {video.kind === 'telegram-link'
                          ? 'محتوى المحاضرة متاح عبر قناة تليجرام الخاصة المرفقة'
                          : 'التسجيل المرئي متاح عبر الرابط المرفق لهذه المحاضرة'}
                      </p>
                      <a
                        href={video.openUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#064E3B] text-white text-sm font-medium rounded-lg hover:bg-[#053e2f]"
                      >
                        <span>{video.kind === 'telegram-link' ? 'فتح في تليجرام' : 'فتح تسجيل المحاضرة'}</span>
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    </div>
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-400 text-sm">
                      لم يُضف رابط فيديو لهذه المحاضرة بعد.
                    </div>
                  )}
                </div>
              )
            )}

            {/* Dedicated Voice/Recording Audio Player */}
            {hasAudio && lecture.audioUrl && (
              <AudioRecordingPlayer
                title="التسجيل الصوتي للمحاضرة"
                url={lecture.audioUrl}
              />
            )}

            {/* Scholarly Summary */}
            <div className="space-y-3 pt-2">
              <h2 className="text-xl font-bold text-slate-900">ملخص المحاضرة والمحاور العلمية</h2>
              <p className="text-sm sm:text-base text-slate-700 leading-relaxed whitespace-pre-line">
                {lecture.summary || 'لا يوجد ملخص نصي مضاف لهذه المحاضرة.'}
              </p>
            </div>
          </div>

          {/* Side Column: Materials & Linked Quiz */}
          <aside className="lg:col-span-4 p-6 sm:p-8 space-y-8 bg-slate-50/50">
            {/* Materials Section */}
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h2 className="text-lg font-bold text-slate-900">الماتيريال المرفقة</h2>
                <span className="text-xs text-slate-500 tabular-nums">
                  {lecture.materials.length} ملفات
                </span>
              </div>

              {lecture.materials.length === 0 ? (
                <p className="text-sm text-slate-500">لا توجد مرفقات لهذه المحاضرة.</p>
              ) : (
                <ul className="divide-y divide-slate-200">
                  {lecture.materials.map((mat, idx) => {
                    if (mat.type === 'audio') {
                      return (
                        <li key={`${mat.title}-${idx}`} className="py-3.5 first:pt-0 last:pb-0">
                          <AudioRecordingPlayer title={mat.title} url={mat.url} compact />
                        </li>
                      );
                    }

                    if (mat.type === 'pdf') {
                      const pdfInfo = getPdfUrlInfo(mat.url);
                      return (
                        <li key={`${mat.title}-${idx}`} className="py-3.5 first:pt-0 last:pb-0 space-y-2.5">
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
                              <FileText className="w-4 h-4 shrink-0 text-[#064E3B]" />
                              <span className="truncate">{mat.title}</span>
                            </div>
                            <p className="text-xs text-slate-500">
                              {getMaterialTypeLabel(mat.type)}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setPdfPreview({ title: mat.title, url: mat.url })}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#064E3B] text-white text-xs font-medium rounded-lg hover:bg-[#053e2f] cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>عرض PDF</span>
                            </button>
                            <a
                              href={pdfInfo.downloadUrl}
                              download
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-300 bg-white text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>تحميل</span>
                            </a>
                          </div>
                        </li>
                      );
                    }

                    return (
                      <li key={`${mat.title}-${idx}`} className="py-3 first:pt-0 last:pb-0">
                        <a
                          href={mat.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group flex items-start justify-between gap-3 hover:text-[#064E3B] transition-colors"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2 text-sm font-medium text-slate-900 group-hover:text-[#064E3B]">
                              <FileText className="w-4 h-4 shrink-0 text-[#064E3B]" />
                              <span className="truncate">{mat.title}</span>
                            </div>
                            <p className="text-xs text-slate-500">
                              {getMaterialTypeLabel(mat.type)}
                            </p>
                          </div>
                          <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-[#064E3B] shrink-0 mt-0.5" />
                        </a>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Linked Lecture Quiz Section */}
            <div className="space-y-4 pt-4 border-t border-slate-200">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900">اختبار المحاضرة</h2>
              </div>

              {!linkedQuiz ? (
                <p className="text-sm text-slate-500">لم يُنشر اختبار مرتبط بهذه المحاضرة بعد.</p>
              ) : (
                <div className="space-y-4">
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold text-slate-900">{linkedQuiz.title}</h3>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {linkedQuiz.questions.length} أسئلة · {linkedQuiz.durationMinutes} دقيقة · النجاح من {linkedQuiz.passingScore}%
                    </p>
                  </div>

                  <div className="space-y-1.5 text-xs text-slate-600 tabular-nums">
                    <div className="flex items-center gap-2">
                      <CalendarClock className="w-4 h-4 text-slate-400 shrink-0" />
                      <span>يفتح: {formatArabicDateTime(linkedQuiz.openAt)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <CalendarClock className="w-4 h-4 text-slate-400 shrink-0" />
                      <span>يغلق: {formatArabicDateTime(linkedQuiz.closeAt)}</span>
                    </div>
                  </div>

                  {submission ? (
                    <div className="space-y-3 pt-1">
                      <div className="flex items-center gap-2 text-sm font-semibold text-[#064E3B]">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span className="tabular-nums">
                          تم تسليم الاختبار · درجتك {submission.score}% ({submission.correctCount}/{submission.totalQuestions})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenQuiz(linkedQuiz)}
                        className="w-full py-2.5 px-4 border border-slate-300 bg-white text-slate-800 text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        مراجعة إجاباتي
                      </button>
                    </div>
                  ) : quizState === 'open' ? (
                    <button
                      type="button"
                      onClick={() => onOpenQuiz(linkedQuiz)}
                      className="w-full py-2.5 px-4 bg-[#064E3B] text-white text-sm font-medium rounded-lg hover:bg-[#053e2f] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <ClipboardCheck className="w-4 h-4" />
                      <span>بدء الاختبار الآن</span>
                    </button>
                  ) : quizState === 'upcoming' ? (
                    <div className="flex items-center gap-2 text-xs font-medium text-amber-700">
                      <Lock className="w-4 h-4 shrink-0" />
                      <span>الاختبار مجدول ولم يفتح بعد</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-xs font-medium text-red-700">
                      <Lock className="w-4 h-4 shrink-0" />
                      <span>انتهى موعد إغلاق الاختبار</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>

      {pdfPreview && (
        <PdfViewerModal
          title={pdfPreview.title}
          url={pdfPreview.url}
          onClose={() => setPdfPreview(null)}
        />
      )}
    </div>
  );
}
