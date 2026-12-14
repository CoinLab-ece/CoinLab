import { useEffect, useRef, useState } from 'react';
import { formatEur } from './format.js';

const COLORS = { BTC: '#f7931a', ETH: '#8c8cff', SOL: '#14f195', EUR: '#f0b90b' };

export function PriceText({ cents, className = '' }) {
  const [flash, setFlash] = useState('');
  const previous = useRef(cents);
  useEffect(() => {
    if (!cents) return undefined;
    if (previous.current && previous.current !== cents) {
      const up = BigInt(cents) >= BigInt(previous.current);
      setFlash(up ? 'flash-up' : 'flash-down');
      const timer = setTimeout(() => setFlash(''), 700);
      previous.current = cents;
      return () => clearTimeout(timer);
    }
    previous.current = cents;
    return undefined;
  }, [cents]);
  if (!cents) return <span className={className}>…</span>;
  return <span className={`tabular rounded-md px-1 ${flash} ${className}`}>{formatEur(cents)}</span>;
}

export function Logo({ compact = false }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-gold text-sm font-bold text-ink">C</span>
      {!compact && (
        <span>
          <span className="block text-base font-semibold leading-none tracking-tight">CoinLab</span>
          <span className="mt-1 block text-[11px] uppercase tracking-[0.16em] text-mist">Simulation</span>
        </span>
      )}
    </span>
  );
}

export function AssetIcon({ asset, size = 'md' }) {
  const dim = size === 'sm' ? 'h-7 w-7 text-xs' : 'h-9 w-9 text-sm';
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full font-semibold text-ink ${dim}`}
      style={{ background: COLORS[asset] || '#848e9c' }}
    >
      {asset === 'EUR' ? '€' : asset?.[0]}
    </span>
  );
}

export function Badge({ children, tone = 'neutral' }) {
  const tones = {
    neutral: 'bg-raised text-mist',
    up: 'bg-mint/15 text-mint',
    down: 'bg-coral/15 text-coral',
    warn: 'bg-gold/15 text-gold',
    ok: 'bg-mint/15 text-mint',
  };
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${tones[tone] || tones.neutral}`}>{children}</span>;
}

export function Skeleton({ className = '' }) {
  return <div className={`skel rounded-xl ${className}`} />;
}

export function Empty({ title, text }) {
  return (
    <div className="rounded-xl border border-dashed border-line px-4 py-8 text-center">
      <p className="font-medium">{title}</p>
      <p className="mt-1 text-sm text-mist">{text}</p>
    </div>
  );
}

export function changeLabel(bps) {
  if (bps == null || bps === '') return null;
  const value = BigInt(bps);
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const raw = abs.toString().padStart(3, '0');
  const body = `${raw.slice(0, -2) || '0'},${raw.slice(-2)} %`;
  return { text: `${negative ? '-' : '+'}${body}`, up: value >= 0n };
}

export function Sparkline({ values, up = true }) {
  if (!values || values.length < 2) return <div className="h-10" />;
  const nums = values.map((value) => Number(value));
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  const span = max - min || 1;
  const points = nums.map((value, index) => {
    const x = (index / (nums.length - 1)) * 100;
    const y = 28 - ((value - min) / span) * 24;
    return `${x},${y}`;
  }).join(' ');
  return (
    <svg viewBox="0 0 100 32" className="h-10 w-full" aria-hidden="true">
      <polyline fill="none" stroke={up ? '#0ecb81' : '#f6465d'} strokeWidth="2" points={points} />
    </svg>
  );
}

export function Donut({ slices }) {
  const total = slices.reduce((sum, slice) => sum + Number(slice.bps || 0), 0) || 1;
  let cursor = 0;
  const stops = slices.map((slice) => {
    const start = (cursor / total) * 100;
    cursor += Number(slice.bps || 0);
    const end = (cursor / total) * 100;
    return `${slice.color} ${start}% ${end}%`;
  });
  return (
    <div className="relative h-36 w-36">
      <div className="h-full w-full rounded-full" style={{ background: `conic-gradient(${stops.join(',')})` }} />
      <div className="absolute inset-4 rounded-full bg-panel" />
    </div>
  );
}

export function CountdownRing({ left, total = 10 }) {
  const radius = 16;
  const length = 2 * Math.PI * radius;
  const ratio = Math.max(0, Math.min(1, left / total));
  return (
    <svg viewBox="0 0 40 40" className="h-10 w-10">
      <circle cx="20" cy="20" r={radius} fill="none" stroke="#2b3139" strokeWidth="3" />
      <circle
        cx="20"
        cy="20"
        r={radius}
        fill="none"
        stroke={left === 0 ? '#f6465d' : '#f0b90b'}
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={`${length * ratio} ${length}`}
        transform="rotate(-90 20 20)"
      />
      <text x="20" y="24" textAnchor="middle" fontSize="11" fill="#eaecef">{left}</text>
    </svg>
  );
}
