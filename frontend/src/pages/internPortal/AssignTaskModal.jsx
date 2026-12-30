import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { X, Upload, Paperclip } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { Select } from '../../components/common/Select';
import { DatePicker, getTodayYMD } from '../../components/common/DatePicker';
import { useBodyScrollLock } from '../../components/common/FormModal';

export const AssignTaskModal = ({ open, onClose, internships = [], onSuccess }) => {
  useBodyScrollLock(open);
  const today = getTodayYMD();
  const [selectedInternIds, setSelectedInternIds] = useState([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [expectedDeliverables, setExpectedDeliverables] = useState('');
  const [category, setCategory] = useState('Development');
  const [priority, setPriority] = useState('Medium');
  const [startDate, setStartDate] = useState(today);
  const [dueDate, setDueDate] = useState(today);
  const [estimatedHours, setEstimatedHours] = useState('4');
  const [recurrence, setRecurrence] = useState('None');
  const [referenceLinks, setReferenceLinks] = useState('');
  const [files, setFiles] = useState([]);

  const mutation = useMutation({
    mutationFn: async (formData) =>
      (await api.post('/intern-portal/tasks', formData)).data,
    onSuccess: (res) => {
      toast.success(res.message || 'Task assigned successfully');
      setTitle('');
      setDescription('');
      setInstructions('');
      setExpectedDeliverables('');
      setReferenceLinks('');
      setSelectedInternIds([]);
      setFiles([]);
      onSuccess?.();
      onClose();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  if (!open) return null;

  const toggleIntern = (id) => {
    setSelectedInternIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const MAX_FILE_BYTES = 10 * 1024 * 1024;
  const handleFileSelect = (e) => {
    const picked = Array.from(e.target.files || []);
    const oversized = picked.find((f) => f.size > MAX_FILE_BYTES);
    if (oversized) {
      toast.error(`"${oversized.name}" exceeds the 10 MB limit.`);
      e.target.value = '';
      return;
    }
    if (picked.length > 5) {
      toast.error('You can attach up to 5 files per task.');
      setFiles(picked.slice(0, 5));
      return;
    }
    setFiles(picked);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!selectedInternIds.length) {
      toast.error('Please select at least one intern');
      return;
    }
    if (new Date(dueDate) < new Date(startDate)) {
      toast.error('Due date must be on or after start date');
      return;
    }
    const fd = new FormData();
    fd.append('title', title);
    fd.append('description', description);
    fd.append('instructions', instructions);
    fd.append('expectedDeliverables', expectedDeliverables);
    fd.append('category', category);
    fd.append('priority', priority);
    fd.append('startDate', startDate);
    fd.append('dueDate', dueDate);
    fd.append('estimatedHours', estimatedHours || '4');
    fd.append('recurrence', recurrence);
    fd.append('referenceLinks', referenceLinks);
    fd.append('internshipIds', selectedInternIds.join(','));
    files.forEach((f) => fd.append('attachments', f));
    mutation.mutate(fd);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050810]/65 p-4 backdrop-blur-sm overscroll-contain">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-[#27272A] dark:bg-[#121215]">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-[#F1F5F9]">Assign New Task</h2>
            <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
              Assign a task to one or multiple interns with clear deliverables and deadlines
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
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-zinc-300">
              Assign To Intern(s) <span className="text-rose-500">*</span>
            </label>
            <div className="flex max-h-32 flex-wrap gap-2 overflow-y-auto rounded-lg border border-slate-200 p-2.5 dark:border-[#27272A] dark:bg-[#18181B]">
              {internships.length === 0 ? (
                <span className="text-xs text-slate-400">No assigned interns available</span>
              ) : (
                internships.map((intern) => {
                  const active = selectedInternIds.includes(intern._id);
                  return (
                    <button
                      key={intern._id}
                      type="button"
                      onClick={() => toggleIntern(intern._id)}
                      className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                        active
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                      }`}
                    >
                      {intern.candidateId?.fullName || intern.internUserId?.name || intern.internshipCode}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Task Title <span className="text-rose-500">*</span></label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Implement JWT Refresh Token Middleware"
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

            <div>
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

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Recurrence</label>
              <Select
                value={recurrence}
                onChange={setRecurrence}
                options={[
                  { value: 'None', label: 'One-time' },
                  { value: 'Daily', label: 'Daily' },
                  { value: 'Weekly', label: 'Weekly' },
                ]}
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
              placeholder="Describe the task goals and requirements..."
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
                placeholder="Step-by-step guidance..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">Expected Deliverables</label>
              <textarea
                rows={2}
                value={expectedDeliverables}
                onChange={(e) => setExpectedDeliverables(e.target.value)}
                placeholder="PR link, unit tests, screenshots..."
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

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">
              Attachments (PDF, Images, DOC, PPT, XLS, TXT, ZIP up to 10MB)
            </label>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-2.5 text-xs text-slate-600 hover:border-indigo-500 dark:border-zinc-700 dark:text-zinc-400">
              <Upload className="h-4 w-4 text-indigo-500" />
              <span>{files.length ? `${files.length} file(s) selected` : 'Click to attach reference documents'}</span>
              <input
                type="file"
                multiple
                accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.txt,.zip"
                className="hidden"
                onChange={handleFileSelect}
              />
            </label>
            {files.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-2">
                {files.map((f, idx) => (
                  <span key={idx} className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[11px] dark:bg-zinc-800">
                    <Paperclip className="h-3 w-3" /> {f.name}
                  </span>
                ))}
              </div>
            )}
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
              {mutation.isPending ? 'Assigning...' : 'Assign Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
