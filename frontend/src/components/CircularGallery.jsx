import { useEffect, useRef } from 'react'
import DepthText from './DepthText'
import './CircularGallery.css'

function lerp(a, b, t) { return a + (b - a) * t }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)) }

export default function CircularGallery({
  items = [],
  bend = 3,
  itemSize = 0.9,
  itemAspect = 1.5,
  gap = 24,
  scrollEase = 0.08,
  textColor = '#ffffff',
  borderRadius = 0.05,
  showTitles = true,
  onItemClick,
  openOnClick = false,
  snap = true,
  autoScroll = 0,
}) {
  const containerRef = useRef(null)
  const labelRefs = useRef([])

  useEffect(() => {
    const container = containerRef.current
    if (!container || items.length === 0) return

    const canvas = document.createElement('canvas')
    canvas.style.position = 'absolute'
    canvas.style.inset = '0'
    canvas.style.width = '100%'
    canvas.style.height = '100%'
    canvas.style.cursor = 'grab'
    container.appendChild(canvas)

    // ── State ─────────────────────────────────────────────────────────────
    let W = container.clientWidth
    let H = container.clientHeight
    const getDpr = () => Math.min(window.devicePixelRatio || 1, 1.25)
    canvas.width = Math.round(W * getDpr())
    canvas.height = Math.round(H * getDpr())

    const ctx = canvas.getContext('2d')

    // Load images
    const imgs = items.map((item) => {
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.src = item.image
      return img
    })

    // Layout
    const ITEM_H = H * clamp(itemSize, 0.2, 2)
    const ITEM_W = ITEM_H * clamp(itemAspect, 0.3, 3)
    const STRIDE = ITEM_W + gap

    let scroll = 0          // current rendered scroll
    let targetScroll = 0    // scroll we're easing toward
    let isDragging = false
    let dragStartX = 0
    let dragStartScroll = 0
    let velocity = 0
    let lastDragX = 0
    let rafId = null
    let hoveredIndex = -1
    let wheelHoldUntil = 0
    const maxScroll = () => Math.max(0, (items.length - 1) * STRIDE)

    // ── Helpers ───────────────────────────────────────────────────────────
    function xForIndex(i) {
      return i * STRIDE - scroll + W / 2 - ITEM_W / 2
    }

    // ── Render ─────────────────────────────────────────────────────────────
    function roundRect(ctx2, x, y, w, h, r) {
      const rr = Math.min(r, w / 2, h / 2)
      ctx2.beginPath()
      ctx2.moveTo(x + rr, y)
      ctx2.lineTo(x + w - rr, y)
      ctx2.quadraticCurveTo(x + w, y, x + w, y + rr)
      ctx2.lineTo(x + w, y + h - rr)
      ctx2.quadraticCurveTo(x + w, y + h, x + w - rr, y + h)
      ctx2.lineTo(x + rr, y + h)
      ctx2.quadraticCurveTo(x, y + h, x, y + h - rr)
      ctx2.lineTo(x, y + rr)
      ctx2.quadraticCurveTo(x, y, x + rr, y)
      ctx2.closePath()
    }

    function render() {
      const dpr = getDpr()
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.save()
      ctx.scale(dpr, dpr)

      const absMax = bend * 0.012          // max vertical offset fraction
      const halfW = W / 2

      items.forEach((item, i) => {
        const labelEl = labelRefs.current[i]
        const x = xForIndex(i)
        if (x + ITEM_W < -50 || x > W + 50) {
          if (labelEl) labelEl.style.visibility = 'hidden'
          return  // cull off-screen
        }

        // Bend: items curve upward at edges, sink at center
        const normX = (x + ITEM_W / 2 - halfW) / halfW   // -1..1
        const bendY = normX * normX * bend * 0.04 * H

        // Scale: items near center are slightly larger
        const scale = 1 - Math.abs(normX) * 0.08
        const iW = ITEM_W * scale
        const iH = ITEM_H * scale
        const iy = (H - iH) / 2 + bendY
        const ix = x + (ITEM_W - iW) / 2

        const rr = borderRadius * iW

        ctx.save()
        roundRect(ctx, ix, iy, iW, iH, rr)
        ctx.clip()

        // Draw image or gradient placeholder
        const img = imgs[i]
        if (img.complete && img.naturalWidth > 0) {
          // cover-fit
          const imgAspect = img.naturalWidth / img.naturalHeight
          const boxAspect = iW / iH
          let sw, sh, sx, sy
          if (imgAspect > boxAspect) {
            sh = iH; sw = sh * imgAspect; sx = ix - (sw - iW) / 2; sy = iy
          } else {
            sw = iW; sh = sw / imgAspect; sx = ix; sy = iy - (sh - iH) / 2
          }
          ctx.drawImage(img, sx, sy, sw, sh)
        } else {
          // Placeholder gradient
          const grd = ctx.createLinearGradient(ix, iy, ix + iW, iy + iH)
          grd.addColorStop(0, '#140b0d')
          grd.addColorStop(0.5, '#141519')
          grd.addColorStop(1, '#0a1610')
          ctx.fillStyle = grd
          ctx.fillRect(ix, iy, iW, iH)
        }

        // Overlay vignette (darkens center slightly for centered DepthText readability)
        const vgrd = ctx.createLinearGradient(ix, iy, ix, iy + iH)
        vgrd.addColorStop(0, 'rgba(0,0,0,0.22)')
        vgrd.addColorStop(0.5, 'rgba(0,0,0,0.44)')
        vgrd.addColorStop(1, 'rgba(0,0,0,0.58)')
        ctx.fillStyle = vgrd
        ctx.fillRect(ix, iy, iW, iH)

        ctx.restore()

        // Hover ring
        if (i === hoveredIndex) {
          ctx.save()
          roundRect(ctx, ix, iy, iW, iH, rr)
          ctx.strokeStyle = 'rgba(16, 185, 129, 0.85)'
          ctx.lineWidth = 2.5
          ctx.stroke()
          ctx.restore()
        }

        // Sync centered DOM DepthText overlay
        if (showTitles && labelEl) {
          labelEl.style.visibility = 'visible'
          labelEl.style.width = `${Math.round(ITEM_W * 0.9)}px`
          labelEl.style.transform = `translate3d(${(ix + iW / 2).toFixed(1)}px, ${(iy + iH / 2).toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(4)})`
        }
      })

      ctx.restore()
    }

    // ── Animation loop (wake-on-demand) ───────────────────────────────────
    let lastTime = 0
    function wake() {
      if (rafId !== null) return
      lastTime = performance.now()
      rafId = requestAnimationFrame(loop)
    }

    function loop(ts) {
      rafId = null
      const dt = Math.min((ts - lastTime) / 16.67, 3)
      lastTime = ts
      const limit = maxScroll()

      if (!isDragging) {
        if (autoScroll > 0) {
          targetScroll += autoScroll * dt
          if (targetScroll > limit + ITEM_W) targetScroll = 0
        }
        // Momentum decay
        if (Math.abs(velocity) > 0.15) {
          targetScroll = clamp(targetScroll + velocity * dt, 0, limit)
          velocity *= Math.pow(0.86, dt)
        } else {
          velocity = 0
          if (snap && ts >= wheelHoldUntil) {
            const nearest = clamp(Math.round(targetScroll / STRIDE), 0, items.length - 1)
            const snapTarget = nearest * STRIDE
            if (Math.abs(targetScroll - snapTarget) < 1) {
              targetScroll = snapTarget
            } else {
              targetScroll = lerp(targetScroll, snapTarget, Math.min(1, 0.12 * dt))
            }
          }
        }
        targetScroll = clamp(targetScroll, 0, limit)
      }

      if (Math.abs(scroll - targetScroll) < 0.25) {
        scroll = targetScroll
      } else {
        scroll = lerp(scroll, targetScroll, Math.min(1, scrollEase * dt * 2.4))
      }

      render()

      const settled =
        !isDragging &&
        autoScroll === 0 &&
        ts >= wheelHoldUntil &&
        Math.abs(velocity) < 0.15 &&
        scroll === targetScroll
      if (!settled) {
        rafId = requestAnimationFrame(loop)
      }
    }
    wake()

    // ── Resize ────────────────────────────────────────────────────────────
    const ro = new ResizeObserver(() => {
      W = container.clientWidth
      H = container.clientHeight
      const dpr = getDpr()
      canvas.width = Math.round(W * dpr)
      canvas.height = Math.round(H * dpr)
      render()
    })
    ro.observe(container)

    // ── Re-render on image load ───────────────────────────────────────────
    imgs.forEach((img) => { img.onload = () => render() })

    // ── Pointer events ────────────────────────────────────────────────────
    function getIndexAt(clientX) {
      const rect = canvas.getBoundingClientRect()
      const mx = clientX - rect.left
      for (let i = 0; i < items.length; i++) {
        const ix = xForIndex(i)
        if (mx >= ix && mx <= ix + ITEM_W) return i
      }
      return -1
    }

    function onPointerDown(e) {
      isDragging = true
      dragStartX = e.clientX
      lastDragX = e.clientX
      dragStartScroll = targetScroll
      velocity = 0
      canvas.style.cursor = 'grabbing'
      canvas.setPointerCapture(e.pointerId)
      wake()
    }

    function onPointerMove(e) {
      const rect = canvas.getBoundingClientRect()
      const mx = e.clientX - rect.left
      let hi = -1
      for (let i = 0; i < items.length; i++) {
        const ix = xForIndex(i)
        if (mx >= ix && mx <= ix + ITEM_W) { hi = i; break }
      }
      const hoverChanged = hi !== hoveredIndex
      hoveredIndex = hi
      canvas.style.cursor = hi >= 0 ? 'pointer' : (isDragging ? 'grabbing' : 'grab')

      if (hoverChanged && !isDragging && rafId === null) {
        render()
      }

      if (!isDragging) return
      const dx = e.clientX - dragStartX
      targetScroll = clamp(dragStartScroll - dx, 0, maxScroll())
      velocity = (lastDragX - e.clientX) * 1.4
      lastDragX = e.clientX
      wake()
    }

    function onPointerUp(e) {
      if (!isDragging) return
      isDragging = false
      canvas.style.cursor = 'grab'
      wake()

      const totalDx = Math.abs(e.clientX - dragStartX)
      if (totalDx < 6 && onItemClick) {
        const idx = getIndexAt(e.clientX)
        if (idx >= 0) onItemClick(items[idx], idx)
      }
    }

    function onWheel(e) {
      e.preventDefault()
      const delta = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * 0.9
      targetScroll = clamp(targetScroll + delta, 0, maxScroll())
      velocity = 0
      wheelHoldUntil = performance.now() + 140
      wake()
    }

    function onKeyDown(e) {
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        targetScroll = clamp(targetScroll + STRIDE, 0, maxScroll())
        velocity = 0
        wheelHoldUntil = performance.now() + 140
        wake()
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        targetScroll = clamp(targetScroll - STRIDE, 0, maxScroll())
        velocity = 0
        wheelHoldUntil = performance.now() + 140
        wake()
      } else if (e.key === 'Enter' && onItemClick) {
        const idx = clamp(Math.round(targetScroll / STRIDE), 0, items.length - 1)
        if (items[idx]) onItemClick(items[idx], idx)
      }
    }

    canvas.addEventListener('pointerdown', onPointerDown)
    canvas.addEventListener('pointermove', onPointerMove)
    canvas.addEventListener('pointerup', onPointerUp)
    canvas.addEventListener('pointercancel', onPointerUp)
    canvas.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('keydown', onKeyDown)

    // ── Cleanup ───────────────────────────────────────────────────────────
    return () => {
      cancelAnimationFrame(rafId)
      ro.disconnect()
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerUp)
      canvas.removeEventListener('wheel', onWheel)
      window.removeEventListener('keydown', onKeyDown)
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas)
    }
  }, [items, bend, itemSize, itemAspect, gap, scrollEase, textColor, borderRadius, showTitles, snap, autoScroll, onItemClick])

  return (
    <div ref={containerRef} className="circular-gallery">
      {showTitles && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            zIndex: 5,
            overflow: 'hidden',
          }}
        >
          {items.map((item, i) => (
            <div
              key={item.text || i}
              ref={(el) => { labelRefs.current[i] = el }}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                visibility: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
                gap: 10,
                willChange: 'transform',
              }}
            >
              {item.text && (
                <DepthText
                  text={item.text}
                  layers={20}
                  depth={2.2}
                  faceColor={textColor}
                  depthColor="#ef4444"
                  gradientDepth
                  tilt={8}
                  pointerTracking
                  smoothing={0.14}
                  perspective={900}
                  autoOrbit
                  orbitSpeed={0.35}
                  fontSize="clamp(1.35rem, 2.4vw, 2.2rem)"
                  fontWeight={900}
                  shadow
                  intro
                />
              )}
              {item.description && (
                <div
                  style={{
                    fontSize: 'clamp(11px, 1vw, 13px)',
                    color: 'rgba(255,255,255,0.82)',
                    textShadow: '0 2px 8px rgba(0,0,0,0.9)',
                    fontWeight: 500,
                    letterSpacing: '0.02em',
                    maxWidth: '92%',
                  }}
                >
                  {item.description}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
