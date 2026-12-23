import { useTheme } from '../context/ThemeContext';

export const useChartTheme = () => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  return {
    isDark,
    gridStroke: isDark ? '#273449' : '#E2E8F0',
    tickStyle: { fontSize: 12, fill: isDark ? '#A1AEC0' : '#64748B' },
    tooltipContentStyle: isDark
      ? {
          backgroundColor: '#1B2638',
          border: '1px solid #273449',
          borderRadius: '10px',
          color: '#F1F5F9',
          fontSize: '12px',
          boxShadow: '0 10px 25px rgba(0, 0, 0, 0.45)',
        }
      : {
          backgroundColor: '#FFFFFF',
          border: '1px solid #E2E8F0',
          borderRadius: '10px',
          color: '#0F172A',
          fontSize: '12px',
        },
    tooltipItemStyle: { color: isDark ? '#F1F5F9' : '#0F172A' },
    tooltipLabelStyle: { color: isDark ? '#A1AEC0' : '#475569', fontWeight: 600, marginBottom: '2px' },
    cursorFill: isDark ? 'rgba(129, 140, 248, 0.08)' : 'rgba(79, 70, 229, 0.06)',
    legendStyle: { fontSize: '12px', color: isDark ? '#A1AEC0' : '#475569' },
    colors: {
      primary: isDark ? '#818CF8' : '#4F46E5',
      success: isDark ? '#34D399' : '#16A34A',
      info: isDark ? '#60A5FA' : '#0EA5E9',
      warning: isDark ? '#FBBF24' : '#F59E0B',
      danger: isDark ? '#FB7185' : '#EF4444',
    },
  };
};
