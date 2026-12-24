import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  Briefcase,
  GraduationCap,
  MapPin,
  Search,
  ArrowRight,
  Building2,
  Users,
  Sun,
  Moon,
  Sparkles,
} from 'lucide-react';
import { api } from '../../services/api';
import { useTheme } from '../../context/ThemeContext';
import { Select } from '../../components/common/Select';

const TYPE_TABS = [
  { id: 'all', label: 'All Opportunities' },
  { id: 'job', label: 'Full-Time & Jobs' },
  { id: 'internship', label: 'Internships' },
];

export const CareersPage = () => {
  const { theme, toggleTheme } = useTheme();
  const [type, setType] = useState('all');
  const [departmentId, setDepartmentId] = useState('');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  const { data: departments = [] } = useQuery({
    queryKey: ['public-departments'],
    queryFn: async () => (await api.get('/public/departments')).data.data,
  });

  const {
    data: jobs = [],
    isLoading,
    isFetching,
  } = useQuery({
    queryKey: ['public-jobs', { type, departmentId, search: debouncedSearch }],
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams();
      if (type !== 'all') params.set('type', type);
      if (departmentId) params.set('departmentId', departmentId);
      if (debouncedSearch) params.set('search', debouncedSearch);
      return (await api.get(`/public/jobs?${params.toString()}`, { signal })).data.data;
    },
    placeholderData: keepPreviousData,
  });

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 dark:bg-[#09090B] dark:text-[#F1F5F9]">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/90 backdrop-blur-md dark:border-[#27272A] dark:bg-[#0E0E11]/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/careers" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-xs font-bold text-white shadow-sm">
              HF
            </div>
            <div>
              <span className="text-base font-semibold tracking-tight text-slate-900 dark:text-[#F1F5F9]">
                HireFlow
              </span>
              <span className="ml-2 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 dark:bg-[#818CF8]/15 dark:text-[#818CF8]">
                Careers
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={(e) => toggleTheme(e)}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 dark:border-[#27272A] dark:bg-[#121215] dark:text-[#A1A1AA] dark:hover:bg-[#18181B]"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <Link
              to="/login"
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-[#27272A] dark:bg-[#121215] dark:text-[#F1F5F9] dark:hover:bg-[#18181B]"
            >
              Staff Login
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="border-b border-slate-200/70 bg-white/60 py-12 dark:border-[#27272A] dark:bg-[#0C0C0F]">
        <div className="mx-auto max-w-6xl px-4 text-center sm:px-6">
          <div className="mx-auto mb-3 inline-flex items-center gap-1.5 rounded-full border border-indigo-200/80 bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700 dark:border-[#818CF8]/30 dark:bg-[#818CF8]/15 dark:text-[#818CF8]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Open Roles &amp; Internships</span>
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900 dark:text-[#F1F5F9] sm:text-4xl">
            Build Your Career with HireFlow
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-600 dark:text-[#A1A1AA] sm:text-base">
            Explore our active full-time positions and internship programs across engineering,
            marketing, design, and operations. Submit your application directly online.
          </p>
        </div>
      </section>

      {/* Filters & Opportunities */}
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-col gap-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-[#27272A] dark:bg-[#121215] lg:flex-row lg:items-center lg:justify-between">
          {/* Type Tabs */}
          <div className="flex flex-wrap gap-1.5">
            {TYPE_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setType(t.id)}
                className={`rounded-lg px-3.5 py-2 text-xs font-medium transition ${
                  type === t.id
                    ? 'bg-indigo-600 text-white shadow-xs dark:bg-[#818CF8] dark:text-[#09090B]'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 dark:bg-[#18181B] dark:text-[#A1A1AA] dark:hover:bg-[#27272A]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Search & Department */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-[#71717A]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                placeholder="Search role, skill, location..."
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm leading-normal text-slate-800 placeholder-slate-400 transition-colors duration-150 focus:border-indigo-500 focus:outline-none dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8]"
              />
            </div>

            <Select
              value={departmentId}
              onChange={setDepartmentId}
              className="sm:w-48"
              placeholder="All Departments"
              options={[
                { value: '', label: 'All Departments' },
                ...departments.map((d) => ({ value: d._id, label: d.name })),
              ]}
            />
          </div>
        </div>

        {/* Listings */}
        {isLoading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div
                key={i}
                className="h-56 animate-pulse rounded-xl border border-slate-200 bg-white p-5 dark:border-[#27272A] dark:bg-[#121215]"
              />
            ))}
          </div>
        ) : !isFetching && jobs.length === 0 ? (
          <div className="rounded-xl border border-slate-200/80 bg-white px-6 py-14 text-center dark:border-[#27272A] dark:bg-[#121215]">
            <Briefcase className="mx-auto h-10 w-10 text-slate-300 dark:text-[#52525B]" />
            <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
              No open opportunities match your filter
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-[#A1A1AA]">
              Try clearing your filters or check back soon for new openings.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {jobs.map((job, idx) => {
              const isIntern = job.employmentType === 'Internship';
              return (
                <motion.div
                  key={job._id}
                  initial={{ opacity: 0, y: 24, scale: 0.95, filter: 'blur(6px)' }}
                  animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
                  whileHover={{
                    y: -5,
                    transition: { type: 'spring', stiffness: 320, damping: 24 },
                  }}
                  transition={{
                    duration: 0.52,
                    delay: Math.min(idx * 0.07, 0.42),
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  style={{ willChange: 'transform, opacity, filter' }}
                  className="group flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs transition-[border-color,box-shadow] duration-300 hover:border-indigo-300 hover:shadow-xl dark:border-[#27272A] dark:bg-[#121215] dark:hover:border-[#818CF8]/50 dark:hover:shadow-black/50"
                >
                  <div>
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          isIntern
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-[#34D399]/15 dark:text-[#34D399]'
                            : 'bg-indigo-50 text-indigo-700 dark:bg-[#818CF8]/15 dark:text-[#818CF8]'
                        }`}
                      >
                        {isIntern ? (
                          <GraduationCap className="h-3.5 w-3.5" />
                        ) : (
                          <Briefcase className="h-3.5 w-3.5" />
                        )}
                        {job.employmentType}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-[#A1A1AA]">
                        <Building2 className="h-3.5 w-3.5" />
                        {job.departmentId?.name}
                      </span>
                    </div>

                    <h3 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
                      {job.title}
                    </h3>
                    <p className="mt-1.5 line-clamp-2 text-xs text-slate-600 dark:text-[#A1A1AA]">
                      {job.description}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-[#A1A1AA]">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {job.location || 'Onsite'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" />
                        {job.openings} {job.openings === 1 ? 'Opening' : 'Openings'}
                      </span>
                      <span>{job.experienceLevel}</span>
                    </div>

                    {job.requiredSkills?.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {job.requiredSkills.slice(0, 4).map((skill) => (
                          <span
                            key={skill}
                            className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-[#18181B] dark:text-[#A1A1AA]"
                          >
                            {skill}
                          </span>
                        ))}
                        {job.requiredSkills.length > 4 && (
                          <span className="text-[11px] text-slate-400">
                            +{job.requiredSkills.length - 4} more
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="mt-5 border-t border-slate-100 pt-4 dark:border-[#27272A]">
                    <Link
                      to={`/apply/${job._id}`}
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-indigo-700 dark:bg-[#818CF8] dark:text-[#09090B] dark:hover:bg-indigo-400"
                    >
                      <span>Apply Now</span>
                      <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 ease-out group-hover:translate-x-1" />
                    </Link>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
};
