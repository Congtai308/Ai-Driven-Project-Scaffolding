import { useState, type ReactNode } from 'react';

/** Thẻ số liệu (hero number) – không phải biểu đồ. */
export function Stat({ label, value, hint, testid }: { label: string; value: ReactNode; hint?: ReactNode; testid?: string }) {
  return (
    <div className="rounded-xl border border-line bg-white p-4" data-testid={testid}>
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
      {hint && <div className="mt-1 text-xs text-muted">{hint}</div>}
    </div>
  );
}

/**
 * Biểu đồ cột 1 chuỗi (độ lớn theo thời gian / theo lần chạy): 1 màu brand, cột mảnh bo 4px phía trên,
 * khe 2px, lưới mờ, tooltip khi hover (vùng bắt chuột cao hơn cột). 1 chuỗi → không cần chú giải; tiêu đề gọi tên.
 */
export function BarChart({ data, format, axisFormat = format, height = 160, empty = 'Chưa có dữ liệu' }: {
  data: Array<{ label: string; value: number; detail?: string }>;
  format: (v: number) => string;
  axisFormat?: (v: number) => string;
  height?: number;
  empty?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  if (!data.length) return <p className="py-8 text-center text-sm text-muted">{empty}</p>;
  const max = Math.max(...data.map((d) => d.value), 1);
  const ticks = [0, 0.5, 1].map((r) => r * max);
  return (
    <div className="relative">
      <div className="flex gap-2">
        <div className="flex w-12 flex-col justify-between text-right text-[10px] text-muted tabular-nums" style={{ height }}>
          {[...ticks].reverse().map((t) => <span key={t}>{axisFormat(t)}</span>)}
        </div>
        <div className="relative flex-1" style={{ height }}>
          {ticks.map((t) => (
            <div key={t} className="absolute inset-x-0 border-t border-line/70" style={{ bottom: `${(t / max) * 100}%` }} />
          ))}
          <div className="absolute inset-0 flex items-end gap-[2px]">
            {data.map((d, i) => (
              <div key={`${d.label}-${i}`} className="flex h-full flex-1 items-end justify-center" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                <div
                  className={`w-full max-w-6 rounded-t-[4px] ${hover === i ? 'bg-brand-strong' : 'bg-brand'}`}
                  style={{ height: `${Math.max((d.value / max) * 100, d.value > 0 ? 1.5 : 0)}%` }}
                />
              </div>
            ))}
          </div>
          {hover !== null && (
            <div
              className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-md border border-line bg-white px-2 py-1 text-xs shadow-sm"
              style={{ left: `${((hover + 0.5) / data.length) * 100}%`, bottom: '100%' }}
            >
              <div className="font-medium">{data[hover]!.label}</div>
              <div className="tabular-nums">{format(data[hover]!.value)}</div>
              {data[hover]!.detail && <div className="text-muted">{data[hover]!.detail}</div>}
            </div>
          )}
        </div>
      </div>
      <div className="ml-14 mt-1 flex justify-between text-[10px] text-muted">
        <span>{data[0]!.label}</span>
        {data.length > 1 && <span>{data[data.length - 1]!.label}</span>}
      </div>
    </div>
  );
}

/** Thanh tỉ lệ (vd % test pass) – có nhãn số, không dựa vào màu. */
export function Meter({ value, label }: { value: number | null; label?: string }) {
  if (value === null) return <span className="text-muted">—</span>;
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-panel">
        <div className="h-full rounded-full bg-brand" style={{ width: `${Math.min(value, 1) * 100}%` }} />
      </div>
      <span className="tabular-nums text-xs">{label ?? `${Math.round(value * 100)}%`}</span>
    </div>
  );
}
