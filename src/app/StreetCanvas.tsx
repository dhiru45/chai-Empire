import { useEffect, useRef } from 'react'
import { StreetScene } from '../render/StreetScene'
import { gameController } from './GameController'

/**
 * Mounts the Three.js street and renders it each animation frame from the
 * controller's read-only scene model. Owns nothing but pixels.
 */
export function StreetCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const hostRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const host = hostRef.current
    if (!canvas || !host) return

    const scene = new StreetScene(canvas)
    const resize = () => {
      const rect = host.getBoundingClientRect()
      scene.resize(Math.max(1, Math.floor(rect.width)), Math.max(1, Math.floor(rect.height)))
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(host)

    const offEvents = gameController.onSimEvent((e) => {
      if (e.type === 'CustomerServed') scene.emote(e.customerId, e.satisfaction >= 0.55 ? 'happy' : 'sad')
      if (e.type === 'CustomerLeft') scene.emote(e.customerId, 'sad')
    })

    let raf = 0
    let last = performance.now()
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      const model = gameController.sceneModel()
      if (model) scene.update(model, dt)
    }
    raf = requestAnimationFrame(frame)

    return () => {
      cancelAnimationFrame(raf)
      offEvents()
      observer.disconnect()
      scene.dispose()
    }
  }, [])

  return (
    <div ref={hostRef} className="relative h-full w-full touch-none overflow-hidden">
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  )
}
