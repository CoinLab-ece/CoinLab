import { useEffect, useRef } from 'react';
import { createChart } from 'lightweight-charts';

export function CandleChart({ candles }) {
  const ref = useRef(null);

  useEffect(() => {
    if (!ref.current) return undefined;
    const chart = createChart(ref.current, {
      height: 380,
      layout: { background: { color: '#12161c' }, textColor: '#848e9c' },
      grid: { vertLines: { color: '#1e2329' }, horzLines: { color: '#1e2329' } },
      rightPriceScale: { borderColor: '#2b3139' },
      timeScale: { borderColor: '#2b3139', timeVisible: true },
    });
    const series = chart.addCandlestickSeries({
      upColor: '#0ecb81',
      downColor: '#f6465d',
      borderVisible: false,
      wickUpColor: '#0ecb81',
      wickDownColor: '#f6465d',
    });
    // Le graphique n'accepte que des nombres. Les centimes entiers restent la source.
    series.setData(
      candles.map((candle) => ({
        time: Math.floor(new Date(candle.time).getTime() / 1000),
        open: Number(candle.open) / 100,
        high: Number(candle.high) / 100,
        low: Number(candle.low) / 100,
        close: Number(candle.close) / 100,
      })),
    );
    chart.timeScale().fitContent();
    const observer = new ResizeObserver(() => {
      if (ref.current) chart.applyOptions({ width: ref.current.clientWidth });
    });
    observer.observe(ref.current);
    return () => {
      observer.disconnect();
      chart.remove();
    };
  }, [candles]);

  return <div ref={ref} className="w-full overflow-hidden rounded-xl" />;
}
