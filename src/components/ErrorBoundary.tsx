import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'حدث خطأ غير متوقع في المنصة.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught error:', error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      let friendlyMessage = 'حدث تعارض تقني أثناء الاتصال بقاعدة البيانات أو تحميل الصفحة.';
      if (this.state.message.includes('Missing or insufficient permissions')) {
        friendlyMessage =
          'لا توجد صلاحية كافية لإتمام هذه العملية، أو لم يكتمل تفعيل الحساب أو نشر قواعد الأمان (firestore.rules) في Firebase بعد.';
      } else if (
        this.state.message.includes('the client is offline') ||
        this.state.message.includes('NOT_FOUND')
      ) {
        friendlyMessage =
          'تعذر الوصول إلى قاعدة بيانات Firestore (تأكد من إنشاء قاعدة البيانات في لوحة Firebase ومن اتصال الإنترنت).';
      }

      return (
        <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6" dir="rtl">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-8 space-y-5">
            <div className="flex items-center gap-3 text-red-700">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h1 className="text-2xl font-bold text-slate-900">تنبيه في النظام</h1>
            </div>
            <p className="text-slate-600 leading-relaxed">{friendlyMessage}</p>
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs font-mono text-slate-500 overflow-auto max-h-36 text-left" dir="ltr">
              {this.state.message}
            </div>
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#064E3B] text-white text-sm font-medium rounded-lg hover:bg-[#053e2f] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>إعادة تحميل المنصة</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
