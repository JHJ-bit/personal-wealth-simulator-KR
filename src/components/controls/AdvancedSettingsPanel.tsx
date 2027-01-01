import { ASSET_DEFS } from '../../data/assets';
import { getPortfolioSummaryMetrics } from '../../engine/metrics';
import { useSimulator } from '../../state/SimulatorContext';
import type { EngineMode, HelpKey, RebalMode } from '../../types/simulator';
import { fmtPct } from '../../utils/format';

interface AdvancedSettingsPanelProps {
  defaultOpen?: boolean;
  standaloneCard?: boolean;
  onOpenHelp: (key: HelpKey, anchorEl: HTMLElement | null) => void;
  onHoverHelp?: (key: HelpKey, anchorEl: HTMLElement) => void;
  onLeaveHelp?: () => void;
}

export function AdvancedSettingsPanel({
  defaultOpen = false,
  standaloneCard = false,
  onOpenHelp,
  onHoverHelp,
  onLeaveHelp,
}: AdvancedSettingsPanelProps) {
  const { state, updateState, updateAssetParam, resetAssetParams } = useSimulator();
  const isBoot = state.engine === 'bootstrap';
  const isFatTail = state.engine === 'fat_tail';
  const { divW } = getPortfolioSummaryMetrics(state);

  const helpBtn = (key: HelpKey, label: string, accent = false) => (
    <button
      type="button"
      data-help-key={key}
      aria-label={`${label} 도움말`}
      onMouseEnter={(e) => onHoverHelp?.(key, e.currentTarget)}
      onMouseLeave={() => onLeaveHelp?.()}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onOpenHelp(key, e.currentTarget);
      }}
      className={`inline-flex h-5 w-5 items-center justify-center rounded-full border text-[10px] font-bold transition ${
        accent
          ? 'border-blue-300 bg-white text-blue-600 hover:border-blue-500 dark:border-sky-700 dark:bg-slate-800 dark:text-sky-300'
          : 'border-slate-300 bg-white text-slate-500 hover:border-blue-500 hover:text-blue-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-sky-400'
      }`}
    >
      ?
    </button>
  );

  const innerContent = (
    <div className="space-y-3 text-xs">
      <div className="grid grid-cols-2 gap-2.5">
        <label className="block space-y-1">
          <span className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span>수익률 생성 엔진</span>
            {helpBtn('engine', '수익률 생성 엔진')}
          </span>
          <select
            value={state.engine}
            onChange={(e) => updateState({ engine: e.target.value as EngineMode })}
            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="parametric">모드 A · 정규분포</option>
            <option value="bootstrap">모드 B · 역사 부트스트랩</option>
            <option value="fat_tail">모드 C · 실증상관·꼬리위험 (Student-t)</option>
          </select>
        </label>
        <label className="block space-y-1">
          <span className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span>기대 물가상승률</span>
            {helpBtn('inflation', '기대 물가상승률')}
          </span>
          <div className="flex items-center rounded-lg border border-slate-300 bg-white px-2 py-2 dark:border-slate-700 dark:bg-slate-900">
            <input
              type="number"
              step={0.1}
              min={0}
              max={15}
              value={+(state.inflation * 100).toFixed(2)}
              onChange={(e) =>
                updateState({
                  inflation: Math.max(0, Math.min(0.15, (parseFloat(e.target.value) || 0) / 100)),
                })
              }
              className="w-full bg-transparent text-right font-semibold tabular outline-none"
            />
            <span className="ml-1 text-slate-400">%</span>
          </div>
        </label>
      </div>

      {/* Engine Description */}
      <div className="rounded-lg border border-slate-200 bg-white/90 p-2.5 text-[11px] leading-relaxed text-slate-600 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-300">
        {isFatTail ? (
          <div>
            <b className="text-blue-600 dark:text-sky-400">모드 C (실증상관 · Student-t):</b> 2005–2024년
            8×8 실제 자산 상관계수(Cholesky)와 두꺼운 꼬리 분포(Student-t, 자유도 5), 로그정규 복리를
            결합했습니다. 미래 기대수익은 보수적 가정치를 유지하면서도 <b>위기 시 동반 급락과 변동성 드래그</b>를
            현실적으로 반영합니다.
          </div>
        ) : !isBoot ? (
          <div>
            <b className="text-blue-600 dark:text-sky-400">모드 A (정규분포):</b> 아래 설정된 자산별
            기대수익률(μ)·변동성(σ)·상관계수(ρ)를 바탕으로 매월 종 모양 확률 난수를 생성합니다. 미래 기대치를
            직접 조절하기 좋지만, 현실의 극단적 폭락(꼬리위험)은 다소 완만하게 나옵니다.
          </div>
        ) : (
          <div>
            <b className="text-blue-600 dark:text-sky-400">모드 B (역사적 부트스트랩):</b> 2005–2024년 실제
            월간 수익률(2008 금융위기·2020 코로나·2022 하락장 포함)에서 특정 월을 통째로 복원추출합니다.{' '}
            <b>위기 시 자산 간 동반 하락과 실제 MDD</b>가 그대로 반영됩니다.
          </div>
        )}
      </div>

      {!isBoot ? (
        <div className="grid grid-cols-2 gap-2.5">
          {isFatTail ? (
            <div className="space-y-1">
              <span className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                <span>자산 간 상관관계</span>
              </span>
              <div className="flex h-[34px] items-center justify-center rounded-lg border border-blue-200 bg-blue-50/70 px-2 text-[11px] font-semibold text-blue-700 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-300">
                실증 8×8 상관행렬 자동 적용
              </div>
            </div>
          ) : (
            <label className="block space-y-1">
              <span className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                <span>주식 간 상관계수 (ρ)</span>
                {helpBtn('rho', '주식 간 상관계수')}
              </span>
              <input
                type="number"
                step={0.05}
                min={0}
                max={0.95}
                value={state.rho}
                onChange={(e) =>
                  updateState({ rho: Math.max(0, Math.min(0.95, parseFloat(e.target.value) || 0)) })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-right font-semibold tabular dark:border-slate-700 dark:bg-slate-900"
              />
            </label>
          )}
          <label className="block space-y-1">
            <span className="flex items-center justify-between text-slate-500 dark:text-slate-400">
              <span>리밸런싱 방식</span>
              {helpBtn('rebal', '리밸런싱 방식')}
            </span>
            <select
              value={state.rebal}
              onChange={(e) => updateState({ rebal: e.target.value as RebalMode })}
              className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="contrib">적립식 매수 리밸런싱</option>
              <option value="annual">매년 12월 전체 리밸런싱</option>
              <option value="none">리밸런싱 없음 (단순 적립)</option>
            </select>
          </label>
        </div>
      ) : (
        <div className="space-y-2 rounded-lg border border-blue-200 bg-blue-50/50 p-2.5 dark:border-sky-900 dark:bg-sky-950/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 font-semibold text-blue-800 dark:text-sky-300">
              <span>부트스트랩 블록 길이</span>
              {helpBtn('block', '부트스트랩 블록 길이', true)}
            </span>
            <select
              value={state.blockMonths}
              onChange={(e) => updateState({ blockMonths: parseInt(e.target.value, 10) || 1 })}
              className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
            >
              <option value={1}>1개월 (단일 월 복원추출)</option>
              <option value={3}>3개월 연속 블록</option>
              <option value={6}>6개월 연속 블록</option>
              <option value={12}>12개월 연속 블록</option>
            </select>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-300">
            <b>역사적 수익률 로데이터</b> 탭에서 전체 시계열 확인 및 커스텀 CSV 업로드가 가능합니다.
          </p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2.5">
        <label className="block space-y-1">
          <span className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span>세제 보너스 공제율</span>
            {helpBtn('taxRate', '세제 보너스 공제율')}
          </span>
          <select
            value={state.taxRate}
            onChange={(e) => {
              const v = parseFloat(e.target.value);
              updateState({ taxRate: isNaN(v) ? 0 : v });
            }}
            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
          >
            <option value={0}>미포함 (계산 안 함)</option>
            <option value={0.132}>13.2% (5,500만 초과)</option>
            <option value={0.165}>16.5% (5,500만 이하)</option>
          </select>
        </label>
        <label className="block space-y-1">
          <span className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span>난수 시드 (재현성)</span>
            {helpBtn('seed', '난수 시드')}
          </span>
          <input
            type="number"
            step={1}
            value={state.seed}
            onChange={(e) => updateState({ seed: parseInt(e.target.value, 10) || 1 })}
            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-right font-semibold tabular dark:border-slate-700 dark:bg-slate-900"
          />
        </label>
      </div>

      {/* Dividend Options */}
      <div className="grid grid-cols-2 gap-2.5">
        <label className="block space-y-1">
          <span className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span>배당금 처리</span>
            {helpBtn('divReinvest', '배당금 처리')}
          </span>
          <select
            value={state.divReinvest ? '1' : '0'}
            onChange={(e) => updateState({ divReinvest: e.target.value === '1' })}
            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="1">배당 재투자 (복리)</option>
            <option value="0">배당 미재투자 (인출·소비)</option>
          </select>
        </label>
        <label className="block space-y-1">
          <span className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span>배당 원천징수</span>
            {helpBtn('divTax', '배당 원천징수')}
          </span>
          <select
            value={state.divTax ? '1' : '0'}
            onChange={(e) => updateState({ divTax: e.target.value === '1' })}
            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="0">미징수 (세전 · 절세계좌)</option>
            <option value="1">15.4% 원천징수 (일반)</option>
          </select>
        </label>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white/90 p-2.5 text-[11px] leading-relaxed text-slate-600 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-300">
        <div>
          <b className="text-blue-600 dark:text-sky-400">
            배당 반영 방식 (가중 연 배당률 {fmtPct(divW, 2)}):
          </b>{' '}
          {state.divReinvest
            ? '발생한 배당을 매월 재투자해 복리 합산합니다.'
            : '발생한 배당을 재투자하지 않고 현금 인출(소비) 처리합니다.'}{' '}
          {state.divTax ? (
            <>
              배당금 지급 시 <b>15.4% 배당소득세 원천징수</b> 후 반영합니다.
            </>
          ) : (
            <>
              별도 원천징수 없이 <b>세전 배당(절세계좌 기준)</b>으로 반영합니다.
            </>
          )}
        </div>
        <div className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
          자산별 내장 연 배당률: {ASSET_DEFS.map((d) => `${d.short} ${(d.div * 100).toFixed(1)}%`).join(' · ')}
        </div>
      </div>

      {/* Editable Asset Expected Return / Volatility Table */}
      <details className="pt-1">
        <summary className="cursor-pointer font-semibold text-blue-600 dark:text-sky-400">
          ▸ 자산별 기대 연수익률(μ) · 변동성(σ) 직접 수정
        </summary>
        <div className="mt-2 space-y-1.5">
          {ASSET_DEFS.map((d) => {
            const p = state.assetParams[d.key];
            return (
              <div
                key={d.key}
                className="space-y-1 rounded-lg border border-slate-200/80 bg-white/70 p-2 dark:border-slate-700 dark:bg-slate-900/50"
              >
                <div className="grid grid-cols-12 items-center gap-1.5 text-[11px]">
                  <span className="col-span-4 truncate font-semibold text-slate-800 dark:text-slate-200">
                    {d.short}
                  </span>
                  <div className="col-span-4 flex items-center rounded border border-slate-300 bg-white px-1.5 py-1 dark:border-slate-700 dark:bg-slate-900">
                    <input
                      type="number"
                      step={0.2}
                      value={(p.muTotal * 100).toFixed(1)}
                      onChange={(e) =>
                        updateAssetParam(d.key, 'muTotal', (parseFloat(e.target.value) || 0) / 100)
                      }
                      className="w-full bg-transparent text-right font-semibold tabular outline-none"
                    />
                    <span className="ml-0.5 text-slate-400">%</span>
                  </div>
                  <div className="col-span-4 flex items-center rounded border border-slate-300 bg-white px-1.5 py-1 dark:border-slate-700 dark:bg-slate-900">
                    <span className="mr-0.5 text-slate-400">σ</span>
                    <input
                      type="number"
                      step={0.5}
                      min={0}
                      value={(p.sigma * 100).toFixed(1)}
                      onChange={(e) =>
                        updateAssetParam(d.key, 'sigma', (parseFloat(e.target.value) || 0) / 100)
                      }
                      className="w-full bg-transparent text-right font-semibold tabular outline-none"
                    />
                    <span className="ml-0.5 text-slate-400">%</span>
                  </div>
                </div>
                <div className="text-[10px] leading-snug text-slate-500 dark:text-slate-400">
                  {d.rationale}
                </div>
              </div>
            );
          })}
        </div>
        <button
          type="button"
          onClick={resetAssetParams}
          className="mt-2 rounded-md border border-slate-300 px-2.5 py-1.5 text-[11px] font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
        >
          기본 가정치로 복원
        </button>
      </details>
    </div>
  );

  if (standaloneCard) {
    return (
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 shadow-sm space-y-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            ⚙️ 고급 설정 (엔진 · 물가 · 세제 · 배당)
          </h2>
        </div>
        {innerContent}
      </section>
    );
  }

  return (
    <details
      open={defaultOpen}
      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/40"
    >
      <summary className="cursor-pointer font-semibold text-slate-700 hover:text-blue-600 dark:text-slate-200 dark:hover:text-sky-400">
        ⚙️ 고급 설정 (수익률 엔진 · 물가 · 세제보너스 · 기대수익 편집)
      </summary>
      <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-700">{innerContent}</div>
    </details>
  );
}
