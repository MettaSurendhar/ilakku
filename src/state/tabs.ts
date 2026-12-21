import { createContext, useContext } from 'react';

export type TabName = 'practise' | 'library' | 'questions' | 'progress';

export const TabContext = createContext<(tab: TabName) => void>(() => {});

/** Moves to another page of the current workspace. */
export const useGoToTab = () => useContext(TabContext);
