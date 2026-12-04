import { useEffect, useRef } from 'react'

export function WorkflowVisual({ step }: { step: number }) {
  const surface = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    surface.current?.parentElement?.dispatchEvent(new Event('workflowstep'))
  }, [step])

  useEffect(() => {
    const canvas = surface.current
    if (!canvas || !('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let closed = false
    let release: (() => void) | undefined
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      void import('./workflow-scene').then(({ mountWorkflowScene }) => {
        if (!closed) release = mountWorkflowScene(canvas)
      }).catch(() => {
        // The CSS illustration remains visible when WebGL is unavailable.
      })
    }, { rootMargin: '250px' })
    observer.observe(canvas)
    return () => {
      closed = true
      observer.disconnect()
      release?.()
    }
  }, [])

  return <div className="workflow-visual" data-step={step} aria-hidden="true"><div className="scene-fallback" /><canvas ref={surface} /></div>
}
