import { ChevronLeft } from 'lucide-react';

export const PortalBackButton = ({ onClick }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label="Go back"
    title="Go back"
    className="no-print mb-3 flex h-9 w-9 items-center justify-center border-0 bg-transparent p-0 text-slate-600 transition hover:text-indigo-600 dark:text-[#A1A1AA] dark:hover:text-[#818CF8] 2xl:absolute 2xl:-left-14 2xl:top-5 2xl:mb-0"
  >
    <ChevronLeft className="h-6 w-6 stroke-[2]" />
  </button>
);
