import { createContext, useContext, type ReactNode } from 'react';
import { fill } from './tr';

// Translation hooks. Standalone the sim is English (keys are the English text);
// a host app such as ArchLab wraps <Workbench/> in SimLangContext.Provider with its own translator.
export interface SimLang {
  lang: string;
  isFa: boolean;
  t: (key: string) => ReactNode;
  ts: (key: string) => string;
  tf: (key: string, params: Record<string, string | number>) => string;
}

export const SimLangContext = createContext<SimLang>({ lang: 'en', isFa: false, t: (k) => k, ts: (k) => k, tf: fill });
export const useLang = () => useContext(SimLangContext);
