import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useHorizontalWheelScroll } from '../../hooks/useHorizontalWheelScroll';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  useDroppable,
  useDraggable,
} from '@dnd-kit/core';
import { toast } from 'sonner';
import { Calendar, User } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { PageHeader } from '../../components/common/PageHeader';
import { SearchBar } from '../../components/common/SearchBar';
import { FilterDropdown } from '../../components/common/FilterDropdown';
import { ConfirmationDialog } from '../../components/common/ConfirmationDialog';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';

const STAGES = ['Applied', 'Screening', 'Interview', 'Offer', 'Hired', 'Rejected'];
const IMPORTANT_STAGES = new Set(['Offer', 'Hired', 'Rejected']);

const STAGE_ACCENTS = {
  Applied: 'border-t-slate-400',
  Screening: 'border-t-sky-500',
  Interview: 'border-t-indigo-600',
  Offer: 'border-t-amber-500',
  Hired: 'border-t-emerald-600',
  Rejected: 'border-t-rose-500',
};

const CandidateCard = ({ candidate, onClick, isOverlay = false }) => {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: candidate._id,
    data: { candidate },
  });

  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;

  return (
    <div
      ref={isOverlay ? undefined : setNodeRef}
      style={style}
      {...(isOverlay ? {} : listeners)}
      {...(isOverlay ? {} : attributes)}
      onClick={onClick}
      className={`cursor-grab rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs transition hover:border-indigo-300 hover:shadow-sm active:cursor-grabbing dark:border-[#27272A] dark:bg-[#121215] dark:shadow-none dark:hover:border-[#818CF8]/50 dark:hover:bg-[#18181B] ${
        isDragging ? 'opacity-40' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
          {candidate.fullName}
        </p>
        <span className="font-mono text-[10px] font-medium text-slate-400 dark:text-[#71717A]">
          {candidate.candidateCode}
        </span>
      </div>
      <p className="mt-1 text-xs font-medium text-indigo-600 dark:text-[#818CF8]">
        {candidate.jobId?.title || 'Unassigned Role'}
      </p>
      <p className="text-[11px] text-slate-500 dark:text-[#A1A1AA]">{candidate.departmentId?.name || ''}</p>
      <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] text-slate-400 dark:border-[#27272A] dark:text-[#71717A]">
        <span className="inline-flex items-center gap-1">
          <User className="h-3 w-3" />
          {candidate.assignedRecruiterId?.name?.split(' ')[0] || 'Unassigned'}
        </span>
        <span className="inline-flex items-center gap-1">
          <Calendar className="h-3 w-3" />
          {candidate.appliedAt ? new Date(candidate.appliedAt).toLocaleDateString() : ''}
        </span>
      </div>
    </div>
  );
};

const StageColumn = ({ stage, candidates, onCardClick }) => {
  const { setNodeRef, isOver } = useDroppable({ id: stage });

  return (
    <div
      ref={setNodeRef}
      className={`flex min-h-[500px] w-72 shrink-0 flex-col rounded-xl border border-slate-200/80 border-t-4 bg-slate-50/70 p-3 transition dark:border-[#27272A] dark:bg-[#0E0E11] ${
        STAGE_ACCENTS[stage]
      } ${isOver ? 'ring-2 ring-indigo-500/40 bg-indigo-50/30 dark:ring-[#818CF8]/50 dark:bg-[#18181B]' : ''}`}
    >
      <div className="mb-3 flex items-center justify-between px-1">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-[#A1A1AA]">
          {stage}
        </h3>
        <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-slate-600 shadow-2xs dark:bg-[#121215] dark:text-[#F1F5F9] dark:ring-1 dark:ring-[#27272A]">
          {candidates.length}
        </span>
      </div>
      <div className="flex-1 space-y-2.5">
        {candidates.map((c) => (
          <CandidateCard
            key={c._id}
            candidate={c}
            onClick={() => onCardClick(c._id)}
          />
        ))}
      </div>
    </div>
  );
};

export const PipelinePage = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const boardScrollRef = useHorizontalWheelScroll();
  const [search, setSearch] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [activeCandidate, setActiveCandidate] = useState(null);
  const [pendingMove, setPendingMove] = useState(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  const { data: departments } = useQuery({
    queryKey: ['departments-active'],
    queryFn: async () => (await api.get('/departments?isActive=true')).data.data,
  });

  const { data: candidates = [], isLoading } = useQuery({
    queryKey: ['pipeline-candidates', { search, departmentId }],
    queryFn: async () => {
      const params = new URLSearchParams({ limit: 200 });
      if (search) params.set('search', search);
      if (departmentId) params.set('departmentId', departmentId);
      return (await api.get(`/candidates?${params.toString()}`)).data.data;
    },
  });

  const stageMutation = useMutation({
    mutationFn: ({ id, stage }) => api.patch(`/candidates/${id}/stage`, { stage }),
    onSuccess: (_, vars) => {
      toast.success(`Moved to ${vars.stage}`);
      queryClient.invalidateQueries({ queryKey: ['pipeline-candidates'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setPendingMove(null);
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const handleDragStart = (event) => {
    setActiveCandidate(event.active.data.current?.candidate || null);
  };

  const handleDragEnd = (event) => {
    setActiveCandidate(null);
    const { active, over } = event;
    if (!over) return;

    const candidate = active.data.current?.candidate;
    const targetStage = over.id;
    if (!candidate || !STAGES.includes(targetStage) || candidate.stage === targetStage) {
      return;
    }

    if (IMPORTANT_STAGES.has(targetStage)) {
      setPendingMove({ candidate, targetStage });
    } else {
      stageMutation.mutate({ id: candidate._id, stage: targetStage });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Recruitment Pipeline"
        subtitle="Drag and drop candidates across hiring stages"
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Pipeline' }]}
      />

      <div className="flex flex-wrap items-center gap-3">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Filter candidates..."
          className="w-full sm:w-64"
        />
        <FilterDropdown
          value={departmentId}
          onChange={setDepartmentId}
          allLabel="All Departments"
          options={(departments || []).map((d) => ({ value: d._id, label: d.name }))}
        />
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={6} />
      ) : (
        <DndContext
          sensors={sensors}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <div ref={boardScrollRef} className="flex gap-4 overflow-x-auto pb-4">
            {STAGES.map((stage) => (
              <StageColumn
                key={stage}
                stage={stage}
                candidates={candidates.filter((c) => c.stage === stage)}
                onCardClick={(id) => navigate(`/candidates/${id}`)}
              />
            ))}
          </div>

          <DragOverlay>
            {activeCandidate ? <CandidateCard candidate={activeCandidate} isOverlay /> : null}
          </DragOverlay>
        </DndContext>
      )}

      <ConfirmationDialog
        open={Boolean(pendingMove)}
        onClose={() => setPendingMove(null)}
        onConfirm={() =>
          stageMutation.mutate({
            id: pendingMove.candidate._id,
            stage: pendingMove.targetStage,
          })
        }
        loading={stageMutation.isPending}
        variant={pendingMove?.targetStage === 'Rejected' ? 'danger' : 'primary'}
        title={`Confirm Move to ${pendingMove?.targetStage || ''}`}
        message={`Move ${pendingMove?.candidate?.fullName} from ${pendingMove?.candidate?.stage} to ${pendingMove?.targetStage}?`}
        confirmText="Confirm Stage Change"
      />
    </div>
  );
};
