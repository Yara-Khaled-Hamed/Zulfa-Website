import { Download, ExternalLink, X } from 'lucide-react';
import { getPdfUrlInfo } from '../lib/scheduleUtils';

interface PdfViewerModalProps {
  title: string;
  url: string;
  onClose: () => void;
}

export function PdfViewerModal({ title, url, onClose }: PdfViewerModalProps) {
  const pdf = getPdfUrlInfo(url);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-5xl h-[85vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate max-w-md">
            {title}
          </h2>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={pdf.downloadUrl}
              download
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#064E3B] text-white text-xs font-medium rounded-lg hover:bg-[#053e2f]"
            >
              <Download className="w-3.5 h-3.5" />
              <span>تحميل PDF</span>
            </a>
            <a
              href={pdf.originalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>فتح في تبويب مستقل</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 px-3 py-2 border border-slate-300 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>إغلاق</span>
            </button>
          </div>
        </div>

        <div className="flex-1 bg-slate-100 flex items-center justify-center">
          {pdf.isTelegramPrivate || !pdf.embedUrl ? (
            <div className="max-w-md bg-white border border-slate-200 rounded-xl p-6 text-center space-y-4">
              <p className="text-sm text-slate-700 leading-relaxed">
                هذا الملف مرفوع في قناة تليجرام خاصة ولا يسمح تليجرام بعرضه داخل إطار خارجي؛ يمكنك فتحه مباشرة في تليجرام.
              </p>
              <a
                href={pdf.originalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#064E3B] text-white text-sm font-medium rounded-lg hover:bg-[#053e2f]"
              >
                <span>فتح الملف في تليجرام</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            </div>
          ) : (
            <iframe
              src={pdf.embedUrl}
              title={title}
              className="w-full h-full border-0"
            />
          )}
        </div>
      </div>
    </div>
  );
}
