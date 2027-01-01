import { useEffect, useRef } from 'react';
import { HelpDetailContent } from '../../components/common/HelpDetailContent';
import { MetricDetailContent } from '../../components/common/MetricDetailContent';
import type { HelpKey, MetricId } from '../../types/simulator';

export type FloatingOverlay =
  | { kind: 'metric'; id: MetricId; anchor: HTMLElement }
  | { kind: 'help'; key: HelpKey; anchor: HTMLElement };

interface FloatingPopoverProps {
  overlay: FloatingOverlay | null;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
}

export function FloatingPopover({ overlay, onMouseEnter, onMouseLeave }: FloatingPopoverProps) {
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const card = cardRef.current;
    if (!overlay || !card) return;
    const rect = overlay.anchor.getBoundingClientRect();
    const cw = card.offsetWidth || 288;
    const ch = card.offsetHeight || 220;
    let left = rect.left;
    let top = rect.bottom + 8;
    if (left + cw > window.innerWidth - 12) left = window.innerWidth - cw - 12;
    if (left < 12) left = 12;
    if (top + ch > window.innerHeight - 12) top = Math.max(12, rect.top - ch - 8);
    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
  }, [overlay]);

  if (!overlay) return null;

  return (
    <div
      ref={cardRef}
      data-floating-card="true"
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className="fixed z-50 w-72 max-w-[calc(100vw-24px)] rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xl dark:border-slate-700 dark:bg-slate-900"
    >
      {overlay.kind === 'metric' ? (
        <MetricDetailContent metricId={overlay.id} />
      ) : (
        <HelpDetailContent helpKey={overlay.key} />
      )}
    </div>
  );
}
