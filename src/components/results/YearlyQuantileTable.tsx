import { useSimulator } from '../../state/SimulatorContext';
import { fmtMan, fmtYearWithAge } from '../../utils/format';

export function YearlyQuantileTable() {
  const { state, lastSim, viewMode } = useSimulator();
  if (!lastSim) return null;
  const R = lastSim;
  const M = R.M;
  const Y = M.Y;
  const isReal = viewMode === 'real';
  const hasAge =
    typeof state.currentAge === 'number' && isFinite(state.currentAge) && state.currentAge > 0;

  const rows: number[] = [];
  for (let y = 1; y <= Y; y++) {
    if (Y <= 20 || y === 1 || y % 2 === 0 || y === Y) rows.push(y);
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs tabular border-collapse">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            <th className="sticky left-0 z-10 bg-slate-50 px-2.5 py-2 text-left whitespace-nowrap dark:bg-slate-800">
              {hasAge ? '나이 (경과 연차)' : '경과 연차'}
            </th>
            <th className="px-2.5 py-2 text-right whitespace-nowrap">투입 원금(명목)</th>
            <th className="px-2.5 py-2 text-right whitespace-nowrap">하위 10%</th>
            <th className="px-2.5 py-2 text-right whitespace-nowrap">하위 25%</th>
            <th className="px-2.5 py-2 text-right whitespace-nowrap font-bold text-blue-600 dark:text-sky-400">
              중앙값 (50%)
            </th>
            <th className="px-2.5 py-2 text-right whitespace-nowrap">상위 75%</th>
            <th className="px-2.5 py-2 text-right whitespace-nowrap">상위 90%</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((y) => {
            const t = y * 12;
            const sc = isReal ? 1 / M.inflF[t] : 1;
            return (
              <tr
                key={y}
                className="border-b border-slate-100 hover:bg-slate-50/80 dark:border-slate-800 dark:hover:bg-slate-800/50"
              >
                <td className="sticky left-0 z-10 bg-white px-2.5 py-1.5 font-semibold whitespace-nowrap dark:bg-slate-900">
                  {fmtYearWithAge(y, state.currentAge, false)}
                </td>
                <td className="px-2.5 py-1.5 text-right text-slate-500 whitespace-nowrap">
                  {fmtMan(R.cumPrinNom[t], false)}
                </td>
                <td className="px-2.5 py-1.5 text-right whitespace-nowrap">{fmtMan(R.pct.p10[t] * sc, false)}</td>
                <td className="px-2.5 py-1.5 text-right whitespace-nowrap">{fmtMan(R.pct.p25[t] * sc, false)}</td>
                <td className="px-2.5 py-1.5 text-right font-bold text-blue-600 whitespace-nowrap dark:text-sky-400">
                  {fmtMan(R.pct.p50[t] * sc, false)}
                </td>
                <td className="px-2.5 py-1.5 text-right whitespace-nowrap">{fmtMan(R.pct.p75[t] * sc, false)}</td>
                <td className="px-2.5 py-1.5 text-right whitespace-nowrap">{fmtMan(R.pct.p90[t] * sc, false)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
