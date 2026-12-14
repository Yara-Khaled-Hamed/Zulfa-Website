import { LogOut, LogIn, UserCog } from 'lucide-react';

export type ActiveSection = 'lectures' | 'quizzes' | 'materials' | 'grades' | 'admin';

interface NavbarProps {
  isAuthenticated: boolean;
  isAdmin: boolean;
  adminUnlocked: boolean;
  hasProfile: boolean;
  activeSection: ActiveSection;
  onNavigate: (section: ActiveSection) => void;
  onOpenAccount?: () => void;
  onAuthAction: () => void;
}

export function Navbar({
  isAuthenticated,
  isAdmin,
  adminUnlocked,
  hasProfile,
  activeSection,
  onNavigate,
  onOpenAccount,
  onAuthAction,
}: NavbarProps) {
  const showAdminTab = isAuthenticated && isAdmin && adminUnlocked;
  const showStudentNav = isAuthenticated && (hasProfile || showAdminTab);

  return (
    <header className="sticky top-0 z-30 bg-[#FFFDF8]/95 backdrop-blur-sm border-b border-[#E8DFC8]">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Academy Emblem + Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate(showAdminTab && !hasProfile ? 'admin' : 'lectures')}
          className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer hover:opacity-85 transition-opacity"
        >
          <img
            src="/favicon.svg"
            alt="شعار أكاديمية زلفي"
            className="w-8 h-8 rounded-lg shrink-0"
          />
          <span className="font-scholarly text-2xl font-bold text-[#0F2D6B]">
            أكاديمية زلفي
          </span>
        </button>

        {/* Zone 2: 4-5 single-line nav links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          {showStudentNav ? (
            <>
              {hasProfile && (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigate('lectures')}
                    className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${
                      activeSection === 'lectures'
                        ? 'text-[#0F2D6B] border-[#C89020] font-semibold'
                        : 'border-transparent hover:text-[#0F2D6B]'
                    }`}
                  >
                    المحاضرات
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('quizzes')}
                    className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${
                      activeSection === 'quizzes'
                        ? 'text-[#0F2D6B] border-[#C89020] font-semibold'
                        : 'border-transparent hover:text-[#0F2D6B]'
                    }`}
                  >
                    الاختبارات
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('materials')}
                    className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${
                      activeSection === 'materials'
                        ? 'text-[#0F2D6B] border-[#C89020] font-semibold'
                        : 'border-transparent hover:text-[#0F2D6B]'
                    }`}
                  >
                    الماتيريال
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('grades')}
                    className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${
                      activeSection === 'grades'
                        ? 'text-[#0F2D6B] border-[#C89020] font-semibold'
                        : 'border-transparent hover:text-[#0F2D6B]'
                    }`}
                  >
                    نتائجي
                  </button>
                </>
              )}
              {showAdminTab && (
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${
                    activeSection === 'admin'
                      ? 'text-[#0F2D6B] border-[#C89020] font-semibold'
                      : 'border-transparent hover:text-[#0F2D6B]'
                  }`}
                >
                  إدارة الأكاديمية
                </button>
              )}
            </>
          ) : (
            <>
              <a href="#curriculum-overview" className="hover:text-[#0F2D6B] transition-colors whitespace-nowrap shrink-0">
                المسارات العلمية
              </a>
              <a href="#schedule-system" className="hover:text-[#0F2D6B] transition-colors whitespace-nowrap shrink-0">
                نظام المحاضرات
              </a>
              <a href="#quiz-system" className="hover:text-[#0F2D6B] transition-colors whitespace-nowrap shrink-0">
                الاختبارات الدورية
              </a>
              <a href="#login-gate" className="hover:text-[#0F2D6B] transition-colors whitespace-nowrap shrink-0">
                بوابة الطالب
              </a>
            </>
          )}
        </nav>

        {/* Zone 3: Account settings (when unlocked) + primary auth button */}
        <div className="flex items-center gap-2 shrink-0">
          {showStudentNav && onOpenAccount && (
            <button
              type="button"
              onClick={onOpenAccount}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#E8DFC8] bg-white text-[#0B1D42] text-xs sm:text-sm font-medium rounded-lg hover:bg-[#F5EFE0] whitespace-nowrap shrink-0 cursor-pointer"
              title="تعديل بيانات الحساب وكلمة المرور"
            >
              <UserCog className="w-4 h-4 text-[#C89020]" />
              <span className="hidden sm:inline">حسابي</span>
            </button>
          )}

          <button
            type="button"
            onClick={onAuthAction}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              isAuthenticated
                ? 'bg-[#F5EFE0] text-[#0B1D42] hover:bg-[#ECE2CA]'
                : 'bg-[#0F2D6B] text-white hover:bg-[#091E4A]'
            }`}
          >
            {isAuthenticated ? (
              <>
                <LogOut className="w-4 h-4" />
                <span>تسجيل الخروج</span>
              </>
            ) : (
              <>
                <LogIn className="w-4 h-4" />
                <span>دخول الطلبة</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Compact mobile navigation row for authenticated students */}
      {showStudentNav && (
        <div className="md:hidden border-t border-[#EFE8D5] px-4 py-2 flex items-center gap-4 overflow-x-auto text-xs font-medium">
          {hasProfile && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('lectures')}
                className={`whitespace-nowrap shrink-0 py-1 ${
                  activeSection === 'lectures' ? 'text-[#0F2D6B] font-bold' : 'text-slate-600'
                }`}
              >
                المحاضرات
              </button>
              <button
                type="button"
                onClick={() => onNavigate('quizzes')}
                className={`whitespace-nowrap shrink-0 py-1 ${
                  activeSection === 'quizzes' ? 'text-[#0F2D6B] font-bold' : 'text-slate-600'
                }`}
              >
                الاختبارات
              </button>
              <button
                type="button"
                onClick={() => onNavigate('materials')}
                className={`whitespace-nowrap shrink-0 py-1 ${
                  activeSection === 'materials' ? 'text-[#0F2D6B] font-bold' : 'text-slate-600'
                }`}
              >
                الماتيريال
              </button>
              <button
                type="button"
                onClick={() => onNavigate('grades')}
                className={`whitespace-nowrap shrink-0 py-1 ${
                  activeSection === 'grades' ? 'text-[#0F2D6B] font-bold' : 'text-slate-600'
                }`}
              >
                نتائجي
              </button>
            </>
          )}
          {showAdminTab && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className={`whitespace-nowrap shrink-0 py-1 ${
                activeSection === 'admin' ? 'text-[#0F2D6B] font-bold' : 'text-slate-600'
              }`}
            >
              إدارة الأكاديمية
            </button>
          )}
        </div>
      )}
    </header>
  );
}

