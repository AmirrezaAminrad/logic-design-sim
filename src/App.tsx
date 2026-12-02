import { useEffect } from 'react';
import { useStore } from './lib/store';
import Workbench from './Workbench';

// Standalone page: the workbench fills the window and owns the page colours.
export default function App() {
  const theme = useStore((s) => s.theme);
  useEffect(() => {
    document.documentElement.className = `lds ${theme}`;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#10192b' : '#ffffff');
  }, [theme]);
  return <Workbench />;
}
