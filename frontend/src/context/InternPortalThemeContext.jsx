import { createContext, useContext, useCallback } from 'react';
import { flushSync } from 'react-dom';
import { useTheme } from './ThemeContext';
import { useParticleAnimation } from '../hooks/useParticleAnimation';

const InternPortalThemeContext = createContext(null);

export const InternPortalThemeProvider = ({ children }) => {
  const { theme, setThemeDirect } = useTheme();
  const { triggerParticles, isAnimating, ParticleOverlay } = useParticleAnimation();

  const toggleInternTheme = useCallback(() => {
    const targetTheme = theme === 'dark' ? 'light' : 'dark';
    triggerParticles({
      mode: 'theme',
      targetTheme,
      onMidpoint: () => {
        flushSync(() => {
          setThemeDirect(targetTheme);
        });
      },
    });
  }, [theme, setThemeDirect, triggerParticles]);

  return (
    <InternPortalThemeContext.Provider value={{ theme, toggleInternTheme, isAnimating }}>
      {children}
      {ParticleOverlay}
    </InternPortalThemeContext.Provider>
  );
};

export const useInternPortalTheme = () => {
  const ctx = useContext(InternPortalThemeContext);
  if (!ctx) throw new Error('useInternPortalTheme must be used within InternPortalThemeProvider');
  return ctx;
};
