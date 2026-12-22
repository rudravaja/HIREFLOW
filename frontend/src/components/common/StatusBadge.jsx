const STATUS_STYLES = {
  // Stages
  Applied: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  Screening: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
  Interview: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
  Offer: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
  Hired: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  Rejected: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',

  // Jobs / Interviews
  open: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  closed: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  archived: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
  scheduled: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
  completed: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  cancelled: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',

  // Internships & Employees & Onboarding
  Upcoming: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
  Active: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  Completed: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
  Terminated: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
  Onboarding: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
  Pending: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  'In Progress': 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
  Inactive: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',

  // Recommendations
  'Strong Hire': 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  Hire: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
  Hold: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
  'No Hire': 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',

  // Roles
  admin: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
  recruiter: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
  interviewer: 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300',
};

export const StatusBadge = ({ status, className = '' }) => {
  const style =
    STATUS_STYLES[status] || 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${style} ${className}`}
    >
      {status}
    </span>
  );
};
