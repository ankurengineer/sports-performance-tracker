import { useEffect, useRef } from 'react';

export const PageHeader = ({ title, description, children }) => (
  <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
    <div>
      <h1 className="text-3xl">{title}</h1>
      {description && <p className="mt-1 text-sm text-muted">{description}</p>}
    </div>
    <div className="flex flex-wrap gap-2">{children}</div>
  </header>
);

export const Card = ({ title, aside, className = '', children }) => (
  <section className={`card ${className}`}>
    {(title || aside) && (
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg">{title}</h2>
        {aside && <div className="text-sm text-muted">{aside}</div>}
      </div>
    )}
    {children}
  </section>
);

export const Stat = ({ label, value, unit, note }) => (
  <div className="card">
    <p className="text-sm text-muted">{label}</p>
    <p className="mt-1 font-display text-3xl font-bold">
      {value} {unit && <span className="text-base font-semibold text-muted">{unit}</span>}
    </p>
    {note && <p className="mt-1 text-xs text-muted">{note}</p>}
  </div>
);

export const Field = ({ label, error, hint, children }) => (
  <label className="block min-w-0 text-sm">
    <span className="mb-1 block text-muted">{label}</span>
    {children}
    {error ? <span role="alert" className="mt-1 block text-bad">{error}</span> : hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
  </label>
);

export const Segmented = ({ options, value, onChange, label }) => (
  <div role="group" aria-label={label} className="inline-flex rounded-lg border border-line p-1">
    {options.map(([v, text]) => (
      <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}
        className={`cursor-pointer rounded-md px-3 py-1 text-sm font-semibold ${value === v ? 'bg-raised text-chalk' : 'text-muted hover:text-chalk'}`}>
        {text}
      </button>
    ))}
  </div>
);

export const Bar = ({ pct, done, label }) => (
  <div role="progressbar" aria-label={label} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}
    className="h-2 overflow-hidden rounded-full bg-raised">
    <div className={`h-full rounded-full transition-[width] duration-700 ${done ? 'bg-good' : 'bg-track'}`} style={{ width: `${pct}%` }} />
  </div>
);

export const Empty = ({ title, children }) => (
  <div className="rounded-xl border border-dashed border-line p-8 text-center">
    <p className="font-semibold">{title}</p>
    <div className="mt-1 text-sm text-muted">{children}</div>
  </div>
);

export function Modal({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => { ref.current.showModal(); }, []);
  return (
    <dialog ref={ref} onClose={onClose} aria-label={title}
      className="m-auto w-[min(42rem,calc(100%-1.5rem))] max-h-[92dvh] rounded-2xl border border-line bg-panel p-5 text-chalk backdrop:bg-black/70">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xl">{title}</h2>
        <button type="button" className="btn btn-ghost" onClick={onClose}>Close</button>
      </div>
      {children}
    </dialog>
  );
}
