import { ADV_HELP } from '../../data/presets';
import type { HelpKey } from '../../types/simulator';

export function HelpDetailContent({ helpKey }: { helpKey: HelpKey }) {
  const h = ADV_HELP[helpKey];
  if (!h) return null;
  return (
    <div className="space-y-2.5 text-xs">
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2 dark:border-slate-800">
        <span className="font-bold text-slate-900 dark:text-slate-100">{h.title}</span>
        <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          도움말
        </span>
      </div>
      <p className="whitespace-pre-line text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
        {h.meaning}
      </p>
      <div className="rounded-lg bg-blue-50/80 p-2.5 text-[11px] leading-relaxed text-blue-900 dark:bg-sky-950/50 dark:text-sky-200">
        <b>평균 / 권장 기준:</b> {h.avg}
      </div>
    </div>
  );
}
