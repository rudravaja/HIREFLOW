const STATUS_STYLES = {
  // Stages
  Applied: 'bg-slate-100 text-slate-700 dark:bg-[#18181B] dark:text-[#A1A1AA] dark:ring-1 dark:ring-[#27272A]',
  Screening: 'bg-sky-50 text-sky-700 dark:bg-[#60A5FA]/15 dark:text-[#60A5FA]',
  Interview: 'bg-indigo-50 text-indigo-700 dark:bg-[#818CF8]/15 dark:text-[#818CF8]',
  Offer: 'bg-amber-50 text-amber-700 dark:bg-[#FBBF24]/15 dark:text-[#FBBF24]',
  Hired: 'bg-emerald-50 text-emerald-700 dark:bg-[#34D399]/15 dark:text-[#34D399]',
  Rejected: 'bg-rose-50 text-rose-700 dark:bg-[#FB7185]/15 dark:text-[#FB7185]',

  // Jobs / Interviews
  open: 'bg-emerald-50 text-emerald-700 dark:bg-[#34D399]/15 dark:text-[#34D399]',
  closed: 'bg-slate-100 text-slate-700 dark:bg-[#18181B] dark:text-[#A1A1AA] dark:ring-1 dark:ring-[#27272A]',
  archived: 'bg-amber-50 text-amber-700 dark:bg-[#FBBF24]/15 dark:text-[#FBBF24]',
  scheduled: 'bg-indigo-50 text-indigo-700 dark:bg-[#818CF8]/15 dark:text-[#818CF8]',
  completed: 'bg-emerald-50 text-emerald-700 dark:bg-[#34D399]/15 dark:text-[#34D399]',
  cancelled: 'bg-rose-50 text-rose-700 dark:bg-[#FB7185]/15 dark:text-[#FB7185]',

  // Internships & Employees & Onboarding
  Upcoming: 'bg-sky-50 text-sky-700 dark:bg-[#60A5FA]/15 dark:text-[#60A5FA]',
  Active: 'bg-emerald-50 text-emerald-700 dark:bg-[#34D399]/15 dark:text-[#34D399]',
  'On Leave': 'bg-amber-50 text-amber-700 dark:bg-[#FBBF24]/15 dark:text-[#FBBF24]',
  Completed: 'bg-indigo-50 text-indigo-700 dark:bg-[#818CF8]/15 dark:text-[#818CF8]',
  'Converted to Full-Time': 'bg-emerald-50 text-emerald-700 dark:bg-[#34D399]/15 dark:text-[#34D399]',
  Terminated: 'bg-rose-50 text-rose-700 dark:bg-[#FB7185]/15 dark:text-[#FB7185]',
  Discontinued: 'bg-rose-50 text-rose-700 dark:bg-[#FB7185]/15 dark:text-[#FB7185]',
  Onboarding: 'bg-amber-50 text-amber-700 dark:bg-[#FBBF24]/15 dark:text-[#FBBF24]',
  Pending: 'bg-slate-100 text-slate-700 dark:bg-[#18181B] dark:text-[#A1A1AA] dark:ring-1 dark:ring-[#27272A]',
  'In Progress': 'bg-amber-50 text-amber-700 dark:bg-[#FBBF24]/15 dark:text-[#FBBF24]',
  Inactive: 'bg-slate-100 text-slate-700 dark:bg-[#18181B] dark:text-[#71717A] dark:ring-1 dark:ring-[#27272A]',

  // Intern Tasks, Priorities, Submissions & Daily Logs
  Assigned: 'bg-slate-100 text-slate-700 dark:bg-[#18181B] dark:text-[#A1A1AA] dark:ring-1 dark:ring-[#27272A]',
  Accepted: 'bg-sky-50 text-sky-700 dark:bg-[#60A5FA]/15 dark:text-[#60A5FA]',
  'Submitted for Review': 'bg-indigo-50 text-indigo-700 dark:bg-[#818CF8]/15 dark:text-[#818CF8]',
  'Revision Requested': 'bg-rose-50 text-rose-700 dark:bg-[#FB7185]/15 dark:text-[#FB7185]',
  'Revision Required': 'bg-rose-50 text-rose-700 dark:bg-[#FB7185]/15 dark:text-[#FB7185]',
  'Changes Requested': 'bg-rose-50 text-rose-700 dark:bg-[#FB7185]/15 dark:text-[#FB7185]',
  Resubmitted: 'bg-violet-50 text-violet-700 dark:bg-[#818CF8]/15 dark:text-[#818CF8]',
  Approved: 'bg-emerald-50 text-emerald-700 dark:bg-[#34D399]/15 dark:text-[#34D399]',
  'Pending Review': 'bg-amber-50 text-amber-700 dark:bg-[#FBBF24]/15 dark:text-[#FBBF24]',
  Draft: 'bg-slate-100 text-slate-700 dark:bg-[#18181B] dark:text-[#A1A1AA] dark:ring-1 dark:ring-[#27272A]',
  Submitted: 'bg-sky-50 text-sky-700 dark:bg-[#60A5FA]/15 dark:text-[#60A5FA]',
  Reviewed: 'bg-emerald-50 text-emerald-700 dark:bg-[#34D399]/15 dark:text-[#34D399]',
  'Needs Improvement': 'bg-rose-50 text-rose-700 dark:bg-[#FB7185]/15 dark:text-[#FB7185]',
  Low: 'bg-slate-100 text-slate-600 dark:bg-[#18181B] dark:text-[#A1A1AA]',
  Medium: 'bg-sky-50 text-sky-700 dark:bg-[#60A5FA]/15 dark:text-[#60A5FA]',
  High: 'bg-amber-50 text-amber-700 dark:bg-[#FBBF24]/15 dark:text-[#FBBF24]',
  Critical: 'bg-rose-50 text-rose-700 dark:bg-[#FB7185]/15 dark:text-[#FB7185]',

  // Recommendations
  'Strong Hire': 'bg-emerald-50 text-emerald-700 dark:bg-[#34D399]/15 dark:text-[#34D399]',
  Hire: 'bg-sky-50 text-sky-700 dark:bg-[#60A5FA]/15 dark:text-[#60A5FA]',
  Hold: 'bg-amber-50 text-amber-700 dark:bg-[#FBBF24]/15 dark:text-[#FBBF24]',
  'No Hire': 'bg-rose-50 text-rose-700 dark:bg-[#FB7185]/15 dark:text-[#FB7185]',

  // Roles
  admin: 'bg-indigo-50 text-indigo-700 dark:bg-[#818CF8]/15 dark:text-[#818CF8]',
  recruiter: 'bg-sky-50 text-sky-700 dark:bg-[#60A5FA]/15 dark:text-[#60A5FA]',
  interviewer: 'bg-violet-50 text-violet-700 dark:bg-[#818CF8]/15 dark:text-[#818CF8]',
  guide: 'bg-purple-50 text-purple-700 dark:bg-[#A78BFA]/15 dark:text-[#A78BFA]',
  mentor: 'bg-emerald-50 text-emerald-700 dark:bg-[#34D399]/15 dark:text-[#34D399]',
  intern: 'bg-amber-50 text-amber-700 dark:bg-[#FBBF24]/15 dark:text-[#FBBF24]',

  // Application Sources
  'Applied Online':
    'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/15 dark:bg-[#34D399]/10 dark:text-[#34D399] dark:ring-[#34D399]/25',
  'Manually Added':
    'bg-slate-100 text-slate-700 ring-1 ring-slate-200 dark:bg-[#18181B] dark:text-[#A1A1AA] dark:ring-[#27272A]',

  // Email Verification
  Verified:
    'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/15 dark:bg-[#34D399]/10 dark:text-[#34D399] dark:ring-[#34D399]/25',
  'Not Verified':
    'bg-slate-100 text-slate-600 ring-1 ring-slate-200 dark:bg-[#18181B] dark:text-[#A1A1AA] dark:ring-[#27272A]',
  'Verification Pending':
    'bg-amber-50 text-amber-700 ring-1 ring-amber-600/15 dark:bg-[#FBBF24]/10 dark:text-[#FBBF24] dark:ring-[#FBBF24]/25',
};

export const StatusBadge = ({ status, className = '' }) => {
  const style =
    STATUS_STYLES[status] || 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${style} ${className}`}
    >
      {status}
    </span>
  );
};
