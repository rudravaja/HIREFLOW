import { Select } from './Select';

export const FilterDropdown = ({
  label,
  value,
  onChange,
  options = [],
  allLabel = 'All',
  className = '',
}) => {
  const mergedOptions = [{ value: '', label: allLabel }, ...options];

  return (
    <div className={`flex flex-col ${className}`}>
      {label && (
        <label className="mb-1 text-xs font-medium text-slate-500 dark:text-[#A1A1AA]">
          {label}
        </label>
      )}
      <Select
        value={value}
        onChange={onChange}
        options={mergedOptions}
        placeholder={allLabel}
      />
    </div>
  );
};
