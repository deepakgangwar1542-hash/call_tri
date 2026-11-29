import { useEffect, useRef } from 'react'
import * as THREE from 'three'

const VERDICT_COLORS = {
  'Low risk': 0x06b6d4, // Cyan Standby
  Elevated: 0xf59e0b,   // Amber Elevated
  'High risk': 0xef4444, // Crimson High Risk
}

export default function ThreeBackground({ verdict = 'Low risk', pulseKey = 0 }) {
  const containerRef = useRef(null)
  const targetColorRef = useRef(new THREE.Color(VERDICT_COLORS['Low risk']))
  const shockwaveRef = useRef(0)

  useEffect(() => {
    const hex = VERDICT_COLORS[verdict] ?? VERDICT_COLORS['Low risk']
    targetColorRef.current.setHex(hex)
    if (verdict === 'High risk') {
      shockwaveRef.current = 1.0
    }
  }, [verdict, pulseKey])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(
      60,
      window.innerWidth / window.innerHeight,
      0.1,
      1000
    )
    camera.position.z = 55

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, powerPreference: 'high-performance' })
    renderer.setSize(window.innerWidth, window.innerHeight)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25))
    container.appendChild(renderer.domElement)

    // 140 particle constellation nodes
    const NODE_COUNT = 140
    const positions = new Float32Array(NODE_COUNT * 3)
    const velocities = []
    for (let i = 0; i < NODE_COUNT; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 110
      positions[i * 3 + 1] = (Math.random() - 0.5) * 70
      positions[i * 3 + 2] = (Math.random() - 0.5) * 40
      velocities.push({
        x: (Math.random() - 0.5) * 0.035,
        y: (Math.random() - 0.5) * 0.035,
        z: (Math.random() - 0.5) * 0.02,
      })
    }

    const particleGeo = new THREE.BufferGeometry()
    particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    const currentColor = new THREE.Color(VERDICT_COLORS['Low risk'])
    const particleMat = new THREE.PointsMaterial({
      color: currentColor,
      size: 0.65,
      transparent: true,
      opacity: 0.78,
    })
    const particles = new THREE.Points(particleGeo, particleMat)
    scene.add(particles)

    // Dynamic proximity lines
    const MAX_LINES = 360
    const linePositions = new Float32Array(MAX_LINES * 6)
    const lineGeo = new THREE.BufferGeometry()
    lineGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3))
    const lineMat = new THREE.LineBasicMaterial({
      color: currentColor,
      transparent: true,
      opacity: 0.16,
    })
    const lines = new THREE.LineSegments(lineGeo, lineMat)
    scene.add(lines)

    // Pulsing radar shockwave ring
    const ringGeo = new THREE.RingGeometry(4.5, 4.85, 64)
    const ringMat = new THREE.MeshBasicMaterial({
      color: currentColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.25,
    })
    const ring = new THREE.Mesh(ringGeo, ringMat)
    ring.position.z = -5
    scene.add(ring)

    let mouseX = 0
    let mouseY = 0
    const onMouseMove = (e) => {
      mouseX = (e.clientX / window.innerWidth - 0.5) * 6
      mouseY = (e.clientY / window.innerHeight - 0.5) * 4
    }
    window.addEventListener('mousemove', onMouseMove, { passive: true })

    const onResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight
      camera.updateProjectionMatrix()
      renderer.setSize(window.innerWidth, window.innerHeight)
    }
    window.addEventListener('resize', onResize)

    let animId = 0
    let clock = 0
    let lastFrame = 0

    const animate = (now = 0) => {
      animId = requestAnimationFrame(animate)
      if (document.hidden) return
      if (now - lastFrame < 32) return
      lastFrame = now
      clock += 0.032

      // Smooth colour transition
      currentColor.lerp(targetColorRef.current, 0.04)
      particleMat.color.copy(currentColor)
      lineMat.color.copy(currentColor)
      ringMat.color.copy(currentColor)

      // Gentle mouse parallax
      camera.position.x += (mouseX - camera.position.x) * 0.03
      camera.position.y += (-mouseY - camera.position.y) * 0.03
      camera.lookAt(0, 0, 0)

      // Update nodes
      const posAttr = particleGeo.attributes.position
      const arr = posAttr.array
      for (let i = 0; i < NODE_COUNT; i++) {
        arr[i * 3] += velocities[i].x
        arr[i * 3 + 1] += velocities[i].y
        arr[i * 3 + 2] += velocities[i].z

        if (arr[i * 3] > 55 || arr[i * 3] < -55) velocities[i].x *= -1
        if (arr[i * 3 + 1] > 35 || arr[i * 3 + 1] < -35) velocities[i].y *= -1
        if (arr[i * 3 + 2] > 20 || arr[i * 3 + 2] < -20) velocities[i].z *= -1
      }
      posAttr.needsUpdate = true

      // Update proximity lines
      let lineIdx = 0
      const thresholdSq = 11 * 11
      for (let i = 0; i < NODE_COUNT && lineIdx < MAX_LINES; i++) {
        const ax = arr[i * 3]
        const ay = arr[i * 3 + 1]
        const az = arr[i * 3 + 2]
        for (let j = i + 1; j < NODE_COUNT && lineIdx < MAX_LINES; j++) {
          const dx = ax - arr[j * 3]
          const dy = ay - arr[j * 3 + 1]
          const dz = az - arr[j * 3 + 2]
          if (dx * dx + dy * dy + dz * dz < thresholdSq) {
            const base = lineIdx * 6
            linePositions[base] = ax
            linePositions[base + 1] = ay
            linePositions[base + 2] = az
            linePositions[base + 3] = arr[j * 3]
            linePositions[base + 4] = arr[j * 3 + 1]
            linePositions[base + 5] = arr[j * 3 + 2]
            lineIdx++
          }
        }
      }
      lineGeo.setDrawRange(0, lineIdx * 2)
      lineGeo.attributes.position.needsUpdate = true

      // Pulsing radar shockwave
      if (shockwaveRef.current > 0.01) {
        shockwaveRef.current *= 0.96
      }
      const baseScale = 1 + ((clock * 0.65) % 4.5)
      const boost = 1 + shockwaveRef.current * 2.2
      ring.scale.setScalar(baseScale * boost)
      ringMat.opacity = Math.max(0.02, 0.28 * (1 - (baseScale - 1) / 4.5) + shockwaveRef.current * 0.25)

      renderer.render(scene, camera)
    }

    animate()

    return () => {
      cancelAnimationFrame(animId)
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('resize', onResize)
      particleGeo.dispose()
      particleMat.dispose()
      lineGeo.dispose()
      lineMat.dispose()
      ringGeo.dispose()
      ringMat.dispose()
      renderer.dispose()
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement)
      }
    }
  }, [])

  return (
    <div
      ref={containerRef}
      className="pointer-events-none fixed inset-0 z-0 opacity-75"
      aria-hidden="true"
    />
  )
}
