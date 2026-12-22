import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Printer, BarChart3, Award, UserCheck, ClipboardCheck } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { api } from '../../services/api';
import { PageHeader } from '../../components/common/PageHeader';
import { DashboardCard } from '../../components/common/DashboardCard';
import { FilterDropdown } from '../../components/common/FilterDropdown';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';

export const ReportsPage = () => {
  const [departmentId, setDepartmentId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const { data: departments = [] } = useQuery({
    queryKey: ['departments-active'],
    queryFn: async () => (await api.get('/departments?isActive=true')).data.data,
  });

  const { data: report, isLoading } = useQuery({
    queryKey: ['reports', { departmentId, dateFrom, dateTo }],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (departmentId) params.set('departmentId', departmentId);
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);
      return (await api.get(`/reports?${params.toString()}`)).data.data;
    },
  });

  const exportCsv = () => {
    if (!report?.departmentBreakdown) return;
    const headers = [
      'Department',
      'Code',
      'Candidates',
      'Active Interns',
      'Completed Internships',
      'Employees',
    ];
    const rows = report.departmentBreakdown.map((d) => [
      d.name,
      d.code,
      d.candidates,
      d.activeInterns,
      d.completedInternships,
      d.employees,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'hireflow-department-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Analytics"
        subtitle="Real-time workforce, recruitment, and internship conversion analytics"
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Reports' }]}
        actions={
          <div className="no-print flex gap-2">
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Download className="h-4 w-4" /> Export CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              <Printer className="h-4 w-4" /> Print Report
            </button>
          </div>
        }
      />

      <div className="no-print flex flex-wrap items-end gap-3">
        <FilterDropdown
          label="Department"
          value={departmentId}
          onChange={setDepartmentId}
          allLabel="All Departments"
          options={departments.map((d) => ({ value: d._id, label: d.name }))}
        />
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">From</label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">To</label>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </div>
      </div>

      {isLoading || !report ? (
        <LoadingSkeleton rows={6} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <DashboardCard
              title="Interview Success Rate"
              value={
                report.rates.interviewSuccessRate !== null
                  ? `${report.rates.interviewSuccessRate}%`
                  : 'N/A'
              }
              icon={Award}
              accentColor="indigo"
            />
            <DashboardCard
              title="Intern-to-Employee Conversion"
              value={
                report.rates.internshipConversionRate !== null
                  ? `${report.rates.internshipConversionRate}%`
                  : 'N/A'
              }
              icon={UserCheck}
              accentColor="emerald"
            />
            <DashboardCard
              title="Onboarding Completion Rate"
              value={
                report.rates.onboardingCompletionRate !== null
                  ? `${report.rates.onboardingCompletionRate}%`
                  : 'N/A'
              }
              icon={ClipboardCheck}
              accentColor="sky"
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-white">
                Department Workforce &amp; Pipeline Breakdown
              </h2>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={report.departmentBreakdown}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="code" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="candidates" name="Candidates" fill="#4F46E5" />
                    <Bar dataKey="activeInterns" name="Active Interns" fill="#16A34A" />
                    <Bar dataKey="employees" name="Employees" fill="#0EA5E9" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-white">
                Candidates by Recruitment Stage
              </h2>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={report.candidatesByStage}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="stage" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Candidates" fill="#6366F1" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
              <BarChart3 className="h-4 w-4 text-indigo-600" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Department Summary Table
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800/50">
                  <tr>
                    <th className="px-4 py-3">Department</th>
                    <th className="px-4 py-3">Candidates</th>
                    <th className="px-4 py-3">Active Interns</th>
                    <th className="px-4 py-3">Completed Internships</th>
                    <th className="px-4 py-3">Employees</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {report.departmentBreakdown.map((d) => (
                    <tr key={d.departmentId}>
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                        {d.name} ({d.code})
                      </td>
                      <td className="px-4 py-3">{d.candidates}</td>
                      <td className="px-4 py-3">{d.activeInterns}</td>
                      <td className="px-4 py-3">{d.completedInternships}</td>
                      <td className="px-4 py-3">{d.employees}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
