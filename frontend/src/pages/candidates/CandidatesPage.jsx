import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Plus, Download, Edit2, Trash2, Archive, Eye } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../../components/common/PageHeader';
import { DataTable } from '../../components/common/DataTable';
import { SearchBar } from '../../components/common/SearchBar';
import { FilterDropdown } from '../../components/common/FilterDropdown';
import { StatusBadge } from '../../components/common/StatusBadge';
import { DatePicker } from '../../components/common/DatePicker';
import { ConfirmationDialog } from '../../components/common/ConfirmationDialog';
import { CandidateFormModal } from './CandidateFormModal';

const STAGES = ['Applied', 'Screening', 'Interview', 'Offer', 'Hired', 'Rejected'];

export const CandidatesPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const canManage = user?.role === 'admin' || user?.role === 'recruiter';
  const isAdmin = user?.role === 'admin';

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [departmentId, setDepartmentId] = useState('');
  const [jobId, setJobId] = useState('');
  const [stage, setStage] = useState('');
  const [source, setSource] = useState(searchParams.get('source') || '');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState('appliedAt');
  const [sortOrder, setSortOrder] = useState('desc');

  const [formOpen, setFormOpen] = useState(false);
  const [editingCandidate, setEditingCandidate] = useState(null);
  const [confirmTarget, setConfirmTarget] = useState(null);

  useEffect(() => {
    const q = searchParams.get('search');
    if (q !== null) setSearch(q);
  }, [searchParams]);

  const { data: departments } = useQuery({
    queryKey: ['departments-active'],
    queryFn: async () => (await api.get('/departments?isActive=true')).data.data,
    enabled: canManage,
  });

  const { data: jobs } = useQuery({
    queryKey: ['jobs-filter'],
    queryFn: async () => (await api.get('/jobs?limit=100')).data.data,
  });

  const { data: candidatesRes, isLoading } = useQuery({
    queryKey: [
      'candidates',
      { search, departmentId, jobId, stage, source, dateFrom, dateTo, page, sortBy, sortOrder },
    ],
    queryFn: async () => {
      const params = new URLSearchParams({ page, limit: 15, sortBy, sortOrder });
      if (search) params.set('search', search);
      if (departmentId) params.set('departmentId', departmentId);
      if (jobId) params.set('jobId', jobId);
      if (stage) params.set('stage', stage);
      if (source) params.set('source', source);
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);
      return (await api.get(`/candidates?${params.toString()}`)).data;
    },
  });

  const archiveMutation = useMutation({
    mutationFn: ({ id, permanent }) =>
      api.delete(`/candidates/${id}${permanent ? '?permanent=true' : ''}`),
    onSuccess: (res) => {
      toast.success(res?.data?.message || 'Candidate updated');
      queryClient.invalidateQueries({ queryKey: ['candidates'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setConfirmTarget(null);
    },
    onError: (err, variables) => {
      const msg = getErrorMessage(err);
      if (variables?.permanent && err?.response?.status === 400 && /archive instead/i.test(msg)) {
        toast.info('This candidate has internship/employee history — you can archive them instead.');
        setConfirmTarget((prev) =>
          prev ? { ...prev, permanent: false, archiveFallback: true } : null
        );
        return;
      }
      toast.error(msg);
      setConfirmTarget(null);
    },
  });

  const handleExportCsv = async () => {
    try {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (departmentId) params.set('departmentId', departmentId);
      if (jobId) params.set('jobId', jobId);
      if (stage) params.set('stage', stage);
      const res = await api.get(`/candidates/export/csv?${params.toString()}`, {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'hireflow-candidates.csv';
      a.click();
      window.URL.revokeObjectURL(url);
      toast.success('Candidates exported to CSV');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to export CSV'));
    }
  };

  const columns = [
    {
      key: 'candidateCode',
      label: 'Candidate ID',
      sortable: true,
      render: (row) => (
        <span className="font-mono text-xs font-semibold text-indigo-600 dark:text-[#818CF8]">
          {row.candidateCode}
        </span>
      ),
    },
    {
      key: 'fullName',
      label: 'Candidate Name',
      sortable: true,
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900 dark:text-[#F1F5F9]">{row.fullName}</p>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-slate-400 dark:text-[#71717A]">{row.email}</span>
            <StatusBadge
              status={
                row.emailVerified
                  ? 'Verified'
                  : row.emailVerificationStatus || 'Not Verified'
              }
              className="px-2 py-0 text-[11px]"
            />
          </div>
        </div>
      ),
    },
    { key: 'phone', label: 'Phone' },
    {
      key: 'jobId',
      label: 'Applied Position',
      render: (row) => row.jobId?.title || '—',
    },
    {
      key: 'departmentId',
      label: 'Department',
      render: (row) => row.departmentId?.name || '—',
    },
    {
      key: 'appliedAt',
      label: 'Applied Date',
      sortable: true,
      render: (row) =>
        row.appliedAt ? new Date(row.appliedAt).toLocaleDateString() : '—',
    },
    {
      key: 'stage',
      label: 'Stage',
      sortable: true,
      render: (row) => <StatusBadge status={row.stage} />,
    },
    {
      key: 'source',
      label: 'Source',
      render: (row) => (
        <StatusBadge status={row.source === 'website' ? 'Applied Online' : 'Manually Added'} />
      ),
    },
    {
      key: 'assignedRecruiterId',
      label: 'Recruiter',
      render: (row) => row.assignedRecruiterId?.name || '—',
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => (
        <div
          className="flex items-center gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => navigate(`/candidates/${row._id}`)}
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-slate-800"
            title="View Profile"
          >
            <Eye className="h-4 w-4" />
          </button>
          {canManage && (
            <button
              type="button"
              onClick={() => {
                setEditingCandidate(row);
                setFormOpen(true);
              }}
              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-slate-800"
              title="Edit"
            >
              <Edit2 className="h-4 w-4" />
            </button>
          )}
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => setConfirmTarget({ candidate: row, permanent: false })}
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-amber-600 dark:hover:bg-slate-800"
                title="Archive"
              >
                <Archive className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setConfirmTarget({ candidate: row, permanent: true })}
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-rose-600 dark:hover:bg-slate-800"
                title="Delete Permanently"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Candidates"
        subtitle={
          user?.role === 'interviewer'
            ? 'Candidates assigned to you for evaluation'
            : 'Manage applicants, resumes, and recruitment stages'
        }
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Candidates' }]}
        actions={
          canManage && (
            <>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#27272A] dark:bg-[#121215] dark:text-[#F1F5F9] dark:hover:bg-[#18181B]"
              >
                <Download className="h-4 w-4" /> Export CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingCandidate(null);
                  setFormOpen(true);
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-indigo-700"
              >
                <Plus className="h-4 w-4" /> Add Candidate
              </button>
            </>
          )
        }
      />

      <div className="flex flex-wrap items-end gap-3">
        <SearchBar
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Search name, email, phone, ID..."
          className="w-full sm:w-64"
        />
        {canManage && departments && (
          <FilterDropdown
            value={departmentId}
            onChange={(v) => {
              setDepartmentId(v);
              setPage(1);
            }}
            allLabel="All Departments"
            options={departments.map((d) => ({ value: d._id, label: d.name }))}
          />
        )}
        <FilterDropdown
          value={jobId}
          onChange={(v) => {
            setJobId(v);
            setPage(1);
          }}
          allLabel="All Positions"
          options={(jobs || []).map((j) => ({ value: j._id, label: j.title }))}
        />
        <FilterDropdown
          value={stage}
          onChange={(v) => {
            setStage(v);
            setPage(1);
          }}
          allLabel="All Stages"
          options={STAGES.map((s) => ({ value: s, label: s }))}
        />
        <FilterDropdown
          value={source}
          onChange={(v) => {
            setSource(v);
            setPage(1);
          }}
          allLabel="All Applications"
          options={[
            { value: 'website', label: 'Applied Online' },
            { value: 'manual', label: 'Manually Added' },
          ]}
        />
        <div className="flex items-center gap-2">
          <div className="w-36">
            <DatePicker
              compact
              value={dateFrom}
              onChange={(val) => {
                setDateFrom(val);
                setPage(1);
              }}
              placeholder="From date"
              title="Applied from"
            />
          </div>
          <div className="w-36">
            <DatePicker
              compact
              value={dateTo}
              onChange={(val) => {
                setDateTo(val);
                setPage(1);
              }}
              placeholder="To date"
              title="Applied to"
            />
          </div>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={candidatesRes?.data || []}
        loading={isLoading}
        pagination={candidatesRes?.meta}
        onPageChange={setPage}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(col, order) => {
          setSortBy(col);
          setSortOrder(order);
        }}
        onRowClick={(row) => navigate(`/candidates/${row._id}`)}
        emptyTitle="No candidates found"
        emptyDescription="Add a candidate or adjust your filters."
      />

      <CandidateFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingCandidate(null);
        }}
        candidate={editingCandidate}
      />

      <ConfirmationDialog
        open={Boolean(confirmTarget)}
        onClose={() => setConfirmTarget(null)}
        onConfirm={() =>
          archiveMutation.mutate({
            id: confirmTarget.candidate._id,
            permanent: confirmTarget.permanent,
          })
        }
        loading={archiveMutation.isPending}
        title={
          confirmTarget?.permanent
            ? 'Delete Candidate Permanently'
            : confirmTarget?.archiveFallback
            ? 'Archive Candidate Instead'
            : 'Archive Candidate'
        }
        message={
          confirmTarget?.permanent
            ? `Permanently delete ${confirmTarget?.candidate?.fullName}? This cannot be undone.`
            : confirmTarget?.archiveFallback
            ? `${confirmTarget?.candidate?.fullName} has internship or employee history and cannot be permanently deleted. Archive them instead? (You can restore archived candidates later.)`
            : `Archive ${confirmTarget?.candidate?.fullName}? You can restore archived candidates later.`
        }
        confirmText={confirmTarget?.permanent ? 'Delete Permanently' : 'Archive'}
      />
    </div>
  );
};
