import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CalendarCheck2, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../../components/common/PageHeader';
import { DashboardCard } from '../../components/common/DashboardCard';
import { DataTable } from '../../components/common/DataTable';
import { StatusBadge } from '../../components/common/StatusBadge';
import { Select } from '../../components/common/Select';
import { DatePicker, getTodayYMD } from '../../components/common/DatePicker';

export const AttendancePage = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isIntern = user?.role === 'intern';
  const canManage = user?.role === 'admin' || user?.role === 'mentor';

  const [selectedInternshipId, setSelectedInternshipId] = useState('');
  const [date, setDate] = useState(getTodayYMD());
  const [status, setStatus] = useState('Present');
  const [notes, setNotes] = useState('');
  const [auditNote, setAuditNote] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['intern-attendance'],
    queryFn: async () => (await api.get('/intern-portal/attendance')).data.data,
  });

  const { data: internships = [] } = useQuery({
    queryKey: ['attendance-internships'],
    queryFn: async () => (await api.get('/internships?limit=100')).data.data,
    enabled: canManage,
  });

  const markMutation = useMutation({
    mutationFn: () =>
      api.post('/intern-portal/attendance', {
        internshipId: selectedInternshipId || undefined,
        date: isIntern ? getTodayYMD() : date,
        status,
        notes,
        auditNote,
      }),
    onSuccess: () => {
      toast.success('Attendance recorded');
      setNotes('');
      setAuditNote('');
      queryClient.invalidateQueries({ queryKey: ['intern-attendance'] });
      queryClient.invalidateQueries({ queryKey: ['intern-dashboard'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const summary = data?.summary || {};
  const records = data?.records || [];

  const columns = [
    { key: 'date', label: 'Date', render: (row) => <span className="tabular-nums">{row.date}</span> },
    ...(canManage
      ? [{ key: 'internId', label: 'Intern', render: (row) => row.internId?.name || '—' }]
      : []),
    { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
    { key: 'notes', label: 'Notes', render: (row) => row.notes || '—' },
    {
      key: 'auditNote',
      label: 'Audit / Correction',
      render: (row) =>
        row.updatedBy ? `${row.auditNote || 'Updated'} (by ${row.updatedBy.name})` : '—',
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Internship Attendance"
        subtitle="Track daily internship attendance separately from daily work reports"
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <DashboardCard title="Attendance Rate" value={`${summary.attendanceRate ?? 0}%`} icon={CalendarCheck2} accentColor="indigo" />
        <DashboardCard title="Present Days" value={summary.present ?? 0} icon={CheckCircle2} accentColor="emerald" />
        <DashboardCard title="Half Days / Leave" value={(summary.halfDay ?? 0) + (summary.leave ?? 0)} icon={Clock} accentColor="amber" />
        <DashboardCard title="Absent Days" value={summary.absent ?? 0} icon={XCircle} accentColor="rose" />
      </div>

      {/* Mark / Manage Attendance */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215]">
        <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
          {isIntern ? `Mark Today's Attendance (${getTodayYMD()})` : 'Mark or Correct Intern Attendance'}
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          {canManage && (
            <Select
              value={selectedInternshipId}
              onChange={setSelectedInternshipId}
              placeholder="Select Intern *"
              options={[
                { value: '', label: 'Select Intern *' },
                ...internships.map((i) => ({
                  value: i._id,
                  label: `${i.candidateId?.fullName || i.internshipCode}`,
                })),
              ]}
            />
          )}
          {canManage && <DatePicker value={date} onChange={setDate} allowClear={false} />}
          <Select
            value={status}
            onChange={setStatus}
            options={
              isIntern
                ? ['Present', 'Half Day', 'Leave']
                : ['Present', 'Absent', 'Half Day', 'Leave', 'Holiday']
            }
          />
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notes (optional)"
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B]"
          />
          {canManage && (
            <input
              value={auditNote}
              onChange={(e) => setAuditNote(e.target.value)}
              placeholder="Audit reason (if correcting)"
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#27272A] dark:bg-[#18181B] sm:col-span-2"
            />
          )}
          <button
            type="button"
            disabled={markMutation.isPending || (canManage && !selectedInternshipId)}
            onClick={() => markMutation.mutate()}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {markMutation.isPending ? 'Saving...' : 'Save Attendance'}
          </button>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={records}
        loading={isLoading}
        emptyTitle="No attendance records"
        emptyDescription="Marked attendance records will appear here."
      />
    </div>
  );
};
