import { BarChart3, CalendarClock, Compass, Database, SlidersHorizontal } from 'lucide-react';
import type { MobileTabId } from '../../types/simulator';

const TABS: Array<{ id: MobileTabId; label: string; icon: typeof BarChart3 }> = [
  { id: 'planner', label: '목표·진단', icon: Compass },
  { id: 'lab', label: '시뮬 결과', icon: BarChart3 },
  { id: 'portfolio', label: '포트폴리오', icon: SlidersHorizontal },
  { id: 'events', label: '이벤트·설정', icon: CalendarClock },
  { id: 'data', label: '데이터', icon: Database },
];

export function BottomNavBar({
  active,
  onChange,
}: {
  active: MobileTabId;
  onChange: (tab: MobileTabId) => void;
}) {
  return (
    <nav
      aria-label="모바일 하단 내비게이션"
      className="fixed right-0 bottom-0 left-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur pb-safe dark:border-slate-800 dark:bg-slate-900/95"
    >
      <div className="mx-auto grid max-w-lg grid-cols-5">
        {TABS.map(({ id, label, icon: Icon }) => {
          const on = active === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChange(id)}
              aria-current={on ? 'page' : undefined}
              className={`relative flex min-h-[58px] flex-col items-center justify-center gap-0.5 px-0.5 text-[10px] font-semibold whitespace-nowrap transition ${
                on
                  ? 'text-blue-600 dark:text-sky-400'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {on && (
                <span className="absolute top-0 h-0.5 w-8 rounded-full bg-blue-600 dark:bg-sky-400" />
              )}
              <Icon className="h-[19px] w-[19px]" strokeWidth={on ? 2.4 : 1.9} />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
