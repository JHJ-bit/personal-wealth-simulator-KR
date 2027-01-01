import { useSimulator } from '../../state/SimulatorContext';

export function Toast({ bottomOffset = 'bottom-5' }: { bottomOffset?: string }) {
  const { toast } = useSimulator();
  if (!toast) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className={`pointer-events-none fixed ${bottomOffset} right-4 left-4 sm:left-auto sm:max-w-sm z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-center sm:text-left text-xs font-medium text-white shadow-lg dark:bg-sky-600`}
    >
      {toast}
    </div>
  );
}
