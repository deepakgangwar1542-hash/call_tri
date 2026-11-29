import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import Topography from './components/Topography'
import Prism from './components/Prism'
import WebThreads from './components/WebThreads'
import CircularGallery from './components/CircularGallery'
import DepthText from './components/DepthText'
import ErrorBoundary from './components/ErrorBoundary'
import { api } from './utils/api'
import { playAlertChime } from './utils/sound'
import { Volume2, VolumeX, ChevronLeft } from 'lucide-react'

const DispatchDesk = lazy(() => import('./components/DispatchDesk'))
const RiskMapReplay = lazy(() => import('./components/RiskMapReplay'))
const ShiftCapacity = lazy(() => import('./components/ShiftCapacity'))
const SystemAudit = lazy(() => import('./components/SystemAudit'))

// ── Gallery items — Picsum seeds chosen to look thematically relevant ──────
const GALLERY_ITEMS = [
  {
    image: '/images/dispatch-desk.jpg',
    text: 'Dispatch Desk',
    description: 'Real-time 999 call triage · KSI scoring · METHANE dispatch',
    alt: 'Dispatch Desk',
    module: 'dispatch',
  },
  {
    image: '/images/risk-map.jpg',
    text: 'Risk Map & Replay',
    description: 'UK STATS19 KSI grid · 22 MTCs · shift replay scrubber',
    alt: 'Risk Map',
    module: 'map',
  },
  {
    image: '/images/shift-capacity.jpg',
    text: 'Shift & Capacity',
    description: 'Fleet readiness · outcome recorder · auto handover brief',
    alt: 'Shift Capacity',
    module: 'shift',
  },
  {
    image: '/images/system-audit.jpg',
    text: 'System & Audit',
    description: 'LightGBM model card · 3-tier thresholds · SHA-256 audit chain',
    alt: 'System Audit',
    module: 'audit',
  },
]

const MODULE_LABELS = {
  dispatch: 'Dispatch Desk',
  map: 'Risk Map & Replay',
  shift: 'Shift & Capacity',
  audit: 'System & Audit',
}

export default function App() {
  // null = gallery home; string = active module
  const [activeModule, setActiveModule] = useState(null)
  const [activeResult, setActiveResult] = useState(null)
  const [pulseKey, setPulseKey] = useState(0)
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [fleet, setFleet] = useState({ dcas: 6, hems: 2, fire: 3 })
  const [calls, setCalls] = useState([])
  const [health, setHealth] = useState(null)
  const [metrics, setMetrics] = useState(null)

  const prevVerdict = useRef(null)

  useEffect(() => {
    api.health().then(setHealth).catch(() => {})
    refreshCalls()
  }, [])

  const refreshCalls = useCallback(() => {
    api.getCalls().then((data) => {
      setCalls(data.calls || [])
      setMetrics(data.metrics || null)
    }).catch(() => {})
  }, [])

  const handleTriageResult = useCallback((result) => {
    setActiveResult(result)
    setPulseKey((k) => k + 1)
    if (
      soundEnabled &&
      result.verdict === 'High risk' &&
      prevVerdict.current !== 'High risk'
    ) {
      playAlertChime()
    }
    prevVerdict.current = result.verdict
  }, [soundEnabled])

  const handleGalleryClick = useCallback((item) => {
    setActiveModule(item.module)
  }, [])

  const goHome = useCallback(() => setActiveModule(null), [])

  const verdict = activeResult?.verdict ?? 'Low risk'
  const usePrismBg = activeModule === 'shift' || activeModule === 'audit'

  // ── GALLERY HOME ─────────────────────────────────────────────────────────
  if (activeModule === null) {
    return (
      <div style={{ position: 'relative', width: '100vw', height: '100vh', overflow: 'hidden', background: 'linear-gradient(135deg, #0b0507 0%, #121316 48%, #050f0a 100%)' }}>
        {/* WebThreads animated background */}
        <div style={{ position: 'fixed', inset: 0, zIndex: 0, pointerEvents: 'none' }}>
          <WebThreads
            colors={['#ef4444', '#71717a', '#18181b', '#10b981', '#dc2626', '#22c55e']}
            coreColor="#ffffff"
            threadCount={8}
            spread={0.5}
            speed={0.84}
            frequency={8.3}
            taper={1.8}
            position={0.27}
            pinch={0.55}
            angle={-12}
            falloff={0.78}
            thickness={0.85}
            brightness={0.65}
            depth={1}
            pulses={0.47}
            shimmer
            mouseStrength={1}
            dpr={0.85}
          />
        </div>

        {/* Header */}
        <div style={{
          position: 'absolute', top: 0, left: 0, right: 0, zIndex: 30,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '18px 32px',
          background: 'linear-gradient(to bottom, rgba(8,8,10,0.92) 0%, transparent 100%)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <img
              src="/images/triagex-logo.jpg"
              alt="TriageX Logo"
              style={{
                width: 40, height: 40, borderRadius: 10, objectFit: 'cover',
                background: '#ffffff', padding: 2,
                boxShadow: '0 0 18px rgba(239,68,68,0.35)',
              }}
            />
            <div>
              <div style={{ fontFamily: 'monospace', fontSize: 11, fontWeight: 700, letterSpacing: '0.15em', color: '#e4e4e7', textTransform: 'uppercase' }}>
                TriageX
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#10b981', display: 'inline-block', animation: 'pulse 2s infinite' }} />
                <span style={{ fontFamily: 'monospace', fontSize: 9, color: '#a1a1aa', textTransform: 'uppercase', letterSpacing: '0.1em' }}>OPERATIONAL</span>
              </div>
            </div>
          </div>
          <button
            onClick={() => setSoundEnabled(s => !s)}
            aria-label={soundEnabled ? 'Mute alert chime' : 'Unmute alert chime'}
            title={soundEnabled ? 'Mute alert chime' : 'Unmute alert chime'}
            style={{
              background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(161,161,170,0.18)',
              borderRadius: 8, padding: '6px 12px', cursor: 'pointer',
              color: soundEnabled ? '#10b981' : '#71717a', display: 'flex', alignItems: 'center', gap: 6,
              fontSize: 12, transition: 'all 0.2s',
            }}
          >
            {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
            {soundEnabled ? 'Sound On' : 'Muted'}
          </button>
        </div>

        {/* Centre title */}
        <div style={{
          position: 'absolute', top: '9%', left: 0, right: 0,
          textAlign: 'center', zIndex: 20, pointerEvents: 'none',
        }}>
          <div style={{
            fontFamily: 'monospace', fontSize: 11, letterSpacing: '0.3em',
            color: 'rgba(16,185,129,0.75)', textTransform: 'uppercase', marginBottom: 10,
          }}>
            SELECT MODULE
          </div>
          <div style={{ pointerEvents: 'auto', display: 'inline-block' }}>
            <DepthText
              text="Emergency Response Platform"
              layers={28}
              depth={2.2}
              depthColor="#10b981"
              gradientDepth
              hoverPush={0.65}
              float={false}
              tilt={10}
              pointerTracking
              smoothing={0.14}
              perspective={900}
              autoOrbit
              orbitSpeed={0.35}
              fontSize="clamp(1.6rem, 3.2vw, 2.75rem)"
              fontWeight={900}
              shadow
              outline={false}
              intro
              faceColor="#ffffff"
            />
          </div>
        </div>

        {/* CircularGallery */}
        <div style={{ position: 'absolute', inset: 0, zIndex: 10, paddingTop: 90 }}>
          <CircularGallery
            items={GALLERY_ITEMS}
            bend={2.5}
            itemSize={0.72}
            itemAspect={1.55}
            gap={28}
            textColor="#ffffff"
            borderRadius={0.055}
            scrollEase={0.14}
            showTitles={true}
            snap={true}
            autoScroll={0}
            openOnClick={false}
            onItemClick={handleGalleryClick}
          />
        </div>

        {/* Footer hint */}
        <div style={{
          position: 'absolute', bottom: 24, left: 0, right: 0,
          textAlign: 'center', zIndex: 30, pointerEvents: 'none',
          fontFamily: 'monospace', fontSize: 10, color: 'rgba(255,255,255,0.3)',
          letterSpacing: '0.12em', textTransform: 'uppercase',
        }}>
          Drag or scroll to browse · Click a card to open
        </div>
      </div>
    )
  }

  // ── MODULE VIEW ───────────────────────────────────────────────────────────
  return (
    <div style={{ position: 'relative', width: '100vw', height: '100vh', overflow: 'hidden', background: 'linear-gradient(135deg, #0b0507 0%, #111215 48%, #050e09 100%)', display: 'flex', flexDirection: 'column' }}>
      {/* Background */}
      {usePrismBg ? (
        <div style={{ position: 'fixed', inset: 0, zIndex: 0, opacity: 0.65, pointerEvents: 'none' }}>
          <Prism
            animationType="rotate"
            timeScale={0.4}
            height={3.5}
            baseWidth={5.5}
            scale={3.6}
            colors={['#ef4444', '#52525b', '#10b981', '#09090b']}
            hueShift={0}
            colorFrequency={1}
            glow={0.75}
            saturation={1.3}
            resolution={0.5}
            dpr={1}
          />
        </div>
      ) : (
        <div style={{ position: 'fixed', inset: 0, zIndex: 0, opacity: 0.72, pointerEvents: 'none' }}>
          <Topography
            color="#ef4444"
            lineCount={22}
            lineWidth={1.2}
            elevation={1}
            foreground={0.2}
            tilt={32}
            speed={0.25}
            direction="forward"
            glow={0.6}
            depthOfField={0.4}
            fog={0.35}
            hoverEffect="lift"
            clickEffect="pulse"
            dpr={1}
          />
        </div>
      )}

      {/* Top bar */}
      <div style={{
        position: 'relative', zIndex: 30, flexShrink: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '10px 20px',
        background: 'linear-gradient(90deg, rgba(20,10,12,0.9) 0%, rgba(15,16,20,0.9) 50%, rgba(8,20,15,0.9) 100%)',
        borderBottom: '1px solid rgba(161,161,170,0.14)',
        backdropFilter: 'blur(12px)',
      }}>
        {/* Back button */}
        <button
          onClick={goHome}
          aria-label="Return to Home Gallery"
          style={{
            display: 'flex', alignItems: 'center', gap: 6,
            background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(161,161,170,0.18)',
            borderRadius: 8, padding: '6px 14px', cursor: 'pointer',
            color: '#a1a1aa', fontSize: 13, fontWeight: 500,
            transition: 'all 0.2s',
          }}
          onMouseEnter={e => { e.currentTarget.style.color = '#10b981'; e.currentTarget.style.borderColor = 'rgba(16,185,129,0.4)' }}
          onMouseLeave={e => { e.currentTarget.style.color = '#a1a1aa'; e.currentTarget.style.borderColor = 'rgba(161,161,170,0.18)' }}
        >
          <ChevronLeft size={15} />
          Home
        </button>

        {/* Module title */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{
            width: 7, height: 7, borderRadius: '50%', background: '#10b981',
            boxShadow: '0 0 8px #10b981', flexShrink: 0,
          }} />
          <span style={{
            fontFamily: 'monospace', fontSize: 12, fontWeight: 700,
            letterSpacing: '0.12em', color: '#e4e4e7', textTransform: 'uppercase',
          }}>
            {MODULE_LABELS[activeModule]}
          </span>
        </div>

        {/* Sound toggle */}
        <button
          onClick={() => setSoundEnabled(s => !s)}
          aria-label={soundEnabled ? 'Mute' : 'Unmute'}
          title={soundEnabled ? 'Mute' : 'Unmute'}
          style={{
            background: 'transparent', border: 'none',
            cursor: 'pointer', color: soundEnabled ? '#10b981' : '#52525b',
            padding: '6px', borderRadius: 6, transition: 'color 0.2s',
          }}
        >
          {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
        </button>
      </div>

      {/* Module content */}
      <div style={{ position: 'relative', zIndex: 10, flex: 1, overflowY: 'auto', padding: '16px 20px' }}>
        <ErrorBoundary onReset={goHome}>
          <Suspense
            fallback={
              <div className="flex h-64 items-center justify-center font-mono text-xs uppercase tracking-widest text-zinc-400">
                Loading module…
              </div>
            }
          >
            {activeModule === 'dispatch' && (
              <DispatchDesk
                fleet={fleet}
                onTriageResult={handleTriageResult}
                activeResult={activeResult}
                onCallLogged={refreshCalls}
              />
            )}
            {activeModule === 'map' && (
              <RiskMapReplay calls={calls} activeResult={activeResult} metrics={metrics} />
            )}
            {activeModule === 'shift' && (
              <ShiftCapacity
                calls={calls}
                metrics={metrics}
                fleet={fleet}
                onRefresh={refreshCalls}
              />
            )}
            {activeModule === 'audit' && (
              <SystemAudit health={health} calls={calls} />
            )}
          </Suspense>
        </ErrorBoundary>
      </div>
    </div>
  )
}
