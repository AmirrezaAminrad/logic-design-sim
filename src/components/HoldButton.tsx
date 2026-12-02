import { useEffect, useRef, useState } from 'react';

const HOLD_MS = 1200; // keep in sync with .hold[data-holding] .hold-fill in sim.css

/**
 * Hold-to-confirm for destructive actions: press and hold (pointer, touch, Space or Enter) for 1.2 s.
 * Releasing early cancels and the fill rewinds.
 */
export default function HoldButton({ onConfirm, label, className = 'btn', children }: {
  onConfirm: () => void; label: string; className?: string; children: React.ReactNode;
}) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const cancel = () => { clearTimeout(timer.current); setHolding(false); };
  const start = () => {
    clearTimeout(timer.current);
    setHolding(true);
    timer.current = setTimeout(() => { setHolding(false); onConfirm(); }, HOLD_MS);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  const isKey = (k: string) => k === ' ' || k === 'Enter';

  return (
    <button
      type="button" className={`${className} hold`} data-holding={holding || undefined} aria-label={label} title={label}
      onPointerDown={(e) => { if (e.button === 0) start(); }}
      onPointerUp={cancel} onPointerLeave={cancel} onPointerCancel={cancel} onBlur={cancel}
      onKeyDown={(e) => { if (isKey(e.key)) { e.preventDefault(); if (!e.repeat) start(); } }}
      onKeyUp={(e) => { if (isKey(e.key)) { e.preventDefault(); cancel(); } }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className="hold-fill" aria-hidden />
      {children}
    </button>
  );
}
