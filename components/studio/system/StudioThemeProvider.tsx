import React, { useEffect, useState } from 'react';
import { getUiPreferences, subscribeToUiPreferences, UiPreferences } from '../../../lib/uiPreferences';
import './StudioTokens.css';
import '../../tube/tube.css';
import '../../tube/refinements.css';
import '../../tube/workspace.css';

const TubeContext = React.createContext(false);
export const useTubeLayout = () => React.useContext(TubeContext);

interface StudioThemeProviderProps {
  children: React.ReactNode;
}

export const StudioThemeProvider: React.FC<StudioThemeProviderProps> = ({ children }) => {
  const [preferences, setPreferences] = useState<UiPreferences>(() => getUiPreferences());

  useEffect(() => subscribeToUiPreferences(setPreferences), []);

  return (
    <div
      className={preferences.layoutMode === 'tube' ? 'studio-theme tube-theme min-h-screen' : 'studio-theme min-h-screen'}
      data-studio-accent={preferences.accentColor}
      data-studio-glass={preferences.glassIntensity}
      data-studio-refraction={preferences.glassRefraction}
      data-studio-density={preferences.posterDensity}
      data-studio-reduce-motion={preferences.reduceMotion ? 'true' : 'false'}
    >
      <TubeContext.Provider value={preferences.layoutMode === 'tube'}>{children}</TubeContext.Provider>
    </div>
  );
};
