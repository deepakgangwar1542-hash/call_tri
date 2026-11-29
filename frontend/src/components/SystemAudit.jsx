import { useRef } from 'react'
import { FileDown, ShieldCheck } from 'lucide-react'
import { api } from '../utils/api'
import LaserFlow from './LaserFlow'

export default function SystemAudit({ health, calls = [] }) {
  const model = health?.model || {}
  const modelCardRef = useRef(null)

  return (
    <div className="space-y-5">
      {/* LaserFlow Stage -> Model Card */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-800/70 bg-[#070a10]/80 px-4 pb-5 pt-28 sm:px-6">
        {/* LaserFlow beam landing on the Model Card */}
        <div className="pointer-events-none absolute inset-0 z-20">
          <LaserFlow
            surfaceRef={modelCardRef}
            beamPosition={0.58}
            color="#3847ff"
            intensity={1.8}
            beamWidth={1.5}
            flare={1.5}
            spread={1.6}
            spill={1.0}
            fog={0.22}
            dust={1.6}
            streaks={1.5}
            dots={1.0}
            pulse={1.5}
            speed={1.4}
            seed={7}
            mouseInteraction={true}
          />
        </div>

        {/* Floating stage label in the laser headroom */}
        <div className="pointer-events-none absolute left-5 top-5 z-10 sm:left-6">
          <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-widest text-indigo-300/90">
            <span className="inline-block h-2 w-2 rounded-full bg-indigo-400 animate-pulse" />
            Model Governance · Cryptographic Integrity
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Calibrated LightGBM ensemble with deterministic 3-tier operating thresholds
          </p>
        </div>

        {/* Model Card (Target Surface) */}
        <div
          ref={modelCardRef}
          className="relative z-10 rounded-2xl border border-indigo-500/25 bg-[#090d16]/95 p-5 shadow-2xl"
        >
          <div className="mb-4 flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-cyan-400" />
            <h2 className="text-base font-semibold uppercase tracking-wider text-slate-100">
              LightGBM + Isotonic Model Card & 3-Tier Operating Thresholds
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
              <div className="text-xs uppercase text-slate-400">Model Version</div>
              <div className="mt-1 font-mono text-sm font-bold text-slate-100">{model.version || '—'}</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
              <div className="text-xs uppercase text-slate-400">Training Years</div>
              <div className="mt-1 font-mono text-sm font-bold text-slate-100">{model.training_years || '—'}</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
              <div className="text-xs uppercase text-slate-400">ROC AUC / PR-AUC</div>
              <div className="mt-1 font-mono text-sm font-bold text-cyan-300">
                {model.auc ?? '—'} / {model.pr_auc ?? '—'}
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
              <div className="text-xs uppercase text-slate-400">Precision @ 2%</div>
              <div className="mt-1 font-mono text-sm font-bold text-emerald-300">
                {model.p_at_2pct != null ? `${(model.p_at_2pct * 100).toFixed(1)}%` : '—'}
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
              <div className="text-xs uppercase text-slate-400">T1 Threshold (80th)</div>
              <div className="mt-1 font-mono text-sm font-bold text-amber-300">{model.threshold_t1 ?? '—'}</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
              <div className="text-xs uppercase text-slate-400">T2 Threshold (85th)</div>
              <div className="mt-1 font-mono text-sm font-bold text-amber-300">{model.threshold_t2 ?? '—'}</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
              <div className="text-xs uppercase text-slate-400">T3 Threshold (95th)</div>
              <div className="mt-1 font-mono text-sm font-bold text-amber-300">{model.threshold_t3 ?? '—'}</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
              <div className="text-xs uppercase text-slate-400">KSI Base Rate</div>
              <div className="mt-1 font-mono text-sm font-bold text-slate-100">
                {model.base_rate != null ? `${(model.base_rate * 100).toFixed(1)}%` : '—'}
              </div>
            </div>
          </div>

          {model.sha256 && (
            <div className="mt-3 rounded-lg border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 font-mono text-xs text-slate-400 break-all">
              Model Artifact SHA-256: <span className="text-cyan-300">{model.sha256}</span>
            </div>
          )}
        </div>
      </div>

      {/* Tamper-Evident Audit Chain */}
      <div className="glass-panel rounded-2xl p-5">
        <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-200">
          Tamper-Evident SHA-256 Audit Chain ({calls.length} Recent Records)
        </h3>
        {calls.length === 0 ? (
          <p className="text-sm text-slate-400">No calls logged yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs uppercase text-slate-400">
                  <th className="py-2.5 pr-4">ID</th>
                  <th className="py-2.5 pr-4">Timestamp (UTC)</th>
                  <th className="py-2.5 pr-4">Verdict</th>
                  <th className="py-2.5 pr-4">Chain Hash</th>
                  <th className="py-2.5 pr-4">Prev Hash</th>
                  <th className="py-2.5">Coroner PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono text-xs">
                {calls.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-900/50">
                    <td className="py-2 pr-3 text-slate-200">#{c.id}</td>
                    <td className="py-2 pr-3 text-slate-400">{c.created_at.slice(0, 19).replace('T', ' ')}</td>
                    <td className="py-2 pr-3 font-sans">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                          c.verdict === 'High risk'
                            ? 'bg-red-500/20 text-red-300'
                            : c.verdict === 'Elevated'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-cyan-500/20 text-cyan-300'
                        }`}
                      >
                        {c.verdict}
                      </span>
                    </td>
                    <td className="py-2 pr-3 text-cyan-300">{c.chain_hash.slice(0, 14)}…</td>
                    <td className="py-2 pr-3 text-slate-500">{c.prev_hash.slice(0, 14)}…</td>
                    <td className="py-2 font-sans">
                      <a
                        href={api.dossierUrl(c.id)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-cyan-400"
                      >
                        <FileDown className="h-3 w-3 text-cyan-300" />
                        PDF
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
