export default function ChipSelector({ label, options, value, onChange, columns = 3 }) {
  const gridCols =
    columns === 6
      ? 'grid-cols-3 sm:grid-cols-6'
      : columns === 2
        ? 'grid-cols-2'
        : 'grid-cols-2 sm:grid-cols-3'

  return (
    <div>
      {label && (
        <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          {label}
        </div>
      )}
      <div className={`grid gap-1.5 ${gridCols}`}>
        {options.map((opt) => {
          const optVal = typeof opt === 'object' ? opt.value : opt
          const optLabel = typeof opt === 'object' ? opt.label : String(opt)
          const active = value === optVal
          return (
            <button
              key={String(optVal)}
              type="button"
              onClick={() => onChange(optVal)}
              className={`rounded-lg border px-2.5 py-1.5 text-left text-xs font-medium transition-all duration-100 cursor-pointer ${
                active
                  ? 'border-emerald-400/70 bg-gradient-to-r from-red-500/20 via-zinc-700/30 to-emerald-500/25 text-emerald-100 shadow-[0_0_12px_rgba(16,185,129,0.22)]'
                  : 'border-zinc-700/70 bg-zinc-900/60 text-zinc-300 hover:border-zinc-500 hover:bg-zinc-800/70'
              }`}
            >
              {optLabel}
            </button>
          )
        })}
      </div>
    </div>
  )
}
