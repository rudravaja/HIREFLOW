import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { X } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { Select } from '../../components/common/Select';
import { DatePicker, getTodayYMD } from '../../components/common/DatePicker';
import { useBodyScrollLock } from '../../components/common/FormModal';

const toYMD = (d) => {
  if (!d) return getTodayYMD();
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return getTodayYMD();
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

export const EditTaskModal = ({ open, onClose, task, onSuccess }) => {
  useBodyScrollLock(open);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [expectedDeliverables, setExpectedDeliverables] = useState('');
  const [category, setCategory] = useState('Development');
  const [priority, setPriority] = useState('Medium');
  const [startDate, setStartDate] = useState(getTodayYMD());
  const [dueDate, setDueDate] = useState(getTodayYMD());
  const [estimatedHours, setEstimatedHours] = useState('4');
  const [referenceLinks, setReferenceLinks] = useState('');

  useEffect(() => {
    if (open && task) {
      setTitle(task.title || '');
      setDescription(task.description || '');
      setInstructions(task.instructions || '');
      setExpectedDeliverables(task.expectedDeliverables || '');
      setCategory(task.category || 'Development');
      setPriority(task.priority || 'Medium');
      setStartDate(toYMD(task.startDate));
      setDueDate(toYMD(task.dueDate));
      setEstimatedHours(String(task.estimatedHours ?? 4));
      setReferenceLinks(Array.isArray(task.referenceLinks) ? task.referenceLinks.join(', ') : '');
    }
  }, [open, task]);

  const mutation = useMutation({
    mutationFn: async (payload) => (await api.patch(`/intern-portal/tasks/${task._id}`, payload)).data,
    onSuccess: (res) => {
      toast.success(res.message || 'Task updated successfully');
      onSuccess?.();
      onClose();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  if (!open || !task) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error('Task title is required');
      return;
    }
    if (new Date(dueDate) < new Date(startDate)) {
      toast.error('Due date must be on or after start date');
      return;
    }
    mutation.mutate({
      title: title.trim(),
      description: description.trim(),
      instructions: instructions.trim(),
      expectedDeliverables: expectedDeliverables.trim(),
      category,
      priority,
      startDate,
      dueDate,
      estimatedHours: Number(estimatedHours) || 4,
      referenceLinks,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050810]/65 p-4 backdrop-blur-sm overscroll-contain">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-[#27272A] dark:bg-[#121215]">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-[#F1F5F9]">
              Edit Task · <span className="font-mono text-indigo-600 dark:text-[#818CF8]">{task.taskCode}</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
              Update task details, priority, deadlines, or reference links
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-zinc-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Task Title <span className="text-rose-500">*</span></label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Category</label>
              <Select
                value={category}
                onChange={setCategory}
                options={[
                  { value: 'Development', label: 'Development' },
                  { value: 'Design', label: 'Design' },
                  { value: 'Marketing', label: 'Marketing' },
                  { value: 'Research', label: 'Research' },
                  { value: 'Testing', label: 'Testing' },
                  { value: 'Documentation', label: 'Documentation' },
                ]}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Priority</label>
              <Select
                value={priority}
                onChange={setPriority}
                options={[
                  { value: 'Low', label: 'Low' },
                  { value: 'Medium', label: 'Medium' },
                  { value: 'High', label: 'High' },
                  { value: 'Critical', label: 'Critical' },
                ]}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Start Date <span className="text-rose-500">*</span></label>
              <DatePicker value={startDate} onChange={setStartDate} />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Due Date <span className="text-rose-500">*</span></label>
              <DatePicker value={dueDate} onChange={setDueDate} minDate={startDate} />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Estimated Hours</label>
              <input
                type="number"
                min="0.5"
                step="0.5"
                value={estimatedHours}
                onChange={(e) => setEstimatedHours(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Description <span className="text-rose-500">*</span></label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Instructions</label>
              <textarea
                rows={2}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Expected Deliverables</label>
              <textarea
                rows={2}
                value={expectedDeliverables}
                onChange={(e) => setExpectedDeliverables(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">
              Reference Links (comma or newline separated)
            </label>
            <input
              type="text"
              value={referenceLinks}
              onChange={(e) => setReferenceLinks(e.target.value)}
              placeholder="https://docs.example.com, https://figma.com/..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={mutation.isPending}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {mutation.isPending ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
