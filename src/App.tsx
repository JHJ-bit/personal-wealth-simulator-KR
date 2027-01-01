import { useEffect, useState } from 'react';
import { DesktopShell } from './shells/desktop/DesktopShell';
import { MobileShell } from './shells/mobile/MobileShell';
import { SimulatorProvider, useSimulator } from './state/SimulatorContext';

function ShellRouter() {
  const { shellMode } = useSimulator();
  const [isNarrow, setIsNarrow] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false,
  );

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)');
    const update = () => setIsNarrow(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  const useMobile = shellMode === 'mobile' || (shellMode === 'auto' && isNarrow);
  return useMobile ? <MobileShell /> : <DesktopShell />;
}

export function App() {
  return (
    <SimulatorProvider>
      <ShellRouter />
    </SimulatorProvider>
  );
}

export default App;
