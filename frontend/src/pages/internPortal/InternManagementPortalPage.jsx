import { Link } from 'react-router-dom';
import { Shield, Users, GraduationCap, ArrowRight, Sun, Moon, ArrowLeft } from 'lucide-react';
import { useInternPortalTheme } from '../../context/InternPortalThemeContext';

const ROLE_CARDS = [
  {
    key: 'guide',
    title: 'Guide Login',
    subtitle: 'Internship Lead / HR Coordinator',
    description:
      'Monitor assigned mentors and interns, track task completion reports, and review team-wide internship performance.',
    to: '/intern-management/login/guide',
    icon: Shield,
    accent: 'from-purple-500/15 to-indigo-500/10 text-purple-600 dark:text-purple-400 border-purple-200/80 dark:border-purple-500/25',
    btn: 'bg-purple-600 hover:bg-purple-700',
  },
  {
    key: 'mentor',
    title: 'Mentor Login',
    subtitle: 'Senior Employee / Team Lead',
    description:
      'View assigned interns, create and assign tasks, review submissions, approve or request revisions, and rate progress.',
    to: '/intern-management/login/mentor',
    icon: Users,
    accent: 'from-emerald-500/15 to-teal-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-200/80 dark:border-emerald-500/25',
    btn: 'bg-emerald-600 hover:bg-emerald-700',
  },
  {
    key: 'intern',
    title: 'Intern Login',
    subtitle: 'Company Intern Workspace',
    description:
      'View assigned tasks, update progress percentages, submit completed deliverables, write daily work logs, and view feedback.',
    to: '/intern-management/login/intern',
    icon: GraduationCap,
    accent: 'from-indigo-500/15 to-sky-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-200/80 dark:border-indigo-500/25',
    btn: 'bg-indigo-600 hover:bg-indigo-700',
  },
];

export const InternManagementPortalPage = () => {
  const { theme, toggleInternTheme, isAnimating } = useInternPortalTheme();

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 dark:bg-[#09090B] dark:text-[#F1F5F9]">
      {/* Standalone Portal Top Bar */}
      <header className="border-b border-slate-200/70 bg-white/90 backdrop-blur-md dark:border-[#27272A] dark:bg-[#0E0E11]/95">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-sm font-bold text-white shadow-sm">
              HF
            </div>
            <div>
              <span className="text-base font-bold tracking-tight">HireFlow</span>
              <span className="ml-2 rounded-full bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-medium text-indigo-600 dark:text-[#818CF8]">
                Intern Management Portal
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#27272A] dark:bg-[#121215] dark:text-zinc-200 dark:hover:bg-[#18181B]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> HireFlow Home
            </Link>
            <button
              type="button"
              disabled={isAnimating}
              onClick={toggleInternTheme}
              aria-label="Toggle theme"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 disabled:opacity-60 dark:border-[#27272A] dark:bg-[#121215] dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#F1F5F9]"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Role Selection Hero & Cards */}
      <main className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300">
            Role-Based Authentication Portal
          </span>
          <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">
            Intern Management System
          </h1>
          <p className="mt-3 text-sm text-slate-600 dark:text-[#A1A1AA]">
            Select your role below to sign in to your dedicated workspace. All portals are synchronized in real time with the HireFlow database.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
          {ROLE_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.key}
                className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md dark:border-[#27272A] dark:bg-[#121215]"
              >
                <div>
                  <div className={`inline-flex h-12 w-12 items-center justify-center rounded-xl border bg-gradient-to-br ${card.accent}`}>
                    <Icon className="h-6 w-6" />
                  </div>
                  <h2 className="mt-5 text-lg font-semibold text-slate-900 dark:text-[#F1F5F9]">{card.title}</h2>
                  <p className="text-xs font-medium text-indigo-600 dark:text-[#818CF8]">{card.subtitle}</p>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-[#A1A1AA]">
                    {card.description}
                  </p>
                </div>

                <Link
                  to={card.to}
                  className={`mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium text-white transition ${card.btn}`}
                >
                  Continue as {card.key.charAt(0).toUpperCase() + card.key.slice(1)} <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
};
