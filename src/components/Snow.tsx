import { useEffect, useRef } from 'react'

interface Flake {
  x: number
  y: number
  r: number
  speed: number
  drift: number
  opacity: number
}

export default function Snow() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const host = canvas.parentElement
    if (!host) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    // Фиксируем ненулевые ссылки, чтобы замыкания видели их без null.
    const canvasEl: HTMLCanvasElement = canvas
    const hostEl: HTMLElement = host
    const context: CanvasRenderingContext2D = ctx

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    let width = 0
    let height = 0
    let flakes: Flake[] = []
    let raf = 0

    const randomFlake = (spawn: boolean): Flake => ({
      x: Math.random() * width,
      y: spawn ? Math.random() * height : -8,
      r: 0.7 + Math.random() * 2,
      speed: 0.25 + Math.random() * 1.05,
      drift: (Math.random() - 0.5) * 0.7,
      opacity: 0.35 + Math.random() * 0.55,
    })

    function resize() {
      const rect = hostEl.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = rect.width
      height = rect.height
      canvasEl.width = Math.round(width * dpr)
      canvasEl.height = Math.round(height * dpr)
      context.setTransform(dpr, 0, 0, dpr, 0, 0)
      const count = Math.min(180, Math.max(40, Math.round((width * height) / 9000)))
      flakes = Array.from({ length: count }, () => randomFlake(true))
    }

    function paint() {
      context.clearRect(0, 0, width, height)
      context.fillStyle = '#ffffff'
      for (const f of flakes) {
        context.globalAlpha = f.opacity
        context.beginPath()
        context.arc(f.x, f.y, f.r, 0, Math.PI * 2)
        context.fill()
      }
      context.globalAlpha = 1
    }

    function step() {
      for (const f of flakes) {
        f.y += f.speed
        f.x += Math.sin(f.y * 0.02) * 0.4 + f.drift
        if (f.y - f.r > height) {
          Object.assign(f, randomFlake(false))
        }
        if (f.x < -8) f.x = width + 8
        else if (f.x > width + 8) f.x = -8
      }
      paint()
      raf = requestAnimationFrame(step)
    }

    resize()
    if (reduceMotion) {
      paint()
    } else {
      raf = requestAnimationFrame(step)
    }

    const ro = new ResizeObserver(resize)
    ro.observe(hostEl)

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    }
  }, [])

  return <canvas ref={canvasRef} className="snow" aria-hidden="true" />
}
