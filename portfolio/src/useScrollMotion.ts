import { useEffect, type RefObject } from 'react'

export function useScrollMotion(container: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = container.current
    if (!root) return
    const preference = matchMedia('(prefers-reduced-motion: reduce)')
    let cancelled = false
    let loading = false
    let cleanup: (() => void) | undefined

    const start = async () => {
      const [{ gsap }, { ScrollTrigger }] = await Promise.all([import('gsap'), import('gsap/ScrollTrigger')])
      if (cancelled) return
      gsap.registerPlugin(ScrollTrigger)
      const motion = gsap.matchMedia()
      cleanup = () => motion.revert()
      motion.add('(prefers-reduced-motion: no-preference)', () => {
        const elements = [...root.querySelectorAll<HTMLElement>('[data-reveal]')]
          .filter((element) => element.getBoundingClientRect().top > innerHeight)
        ScrollTrigger.batch(elements, {
          start: 'top 96%',
          once: true,
          onEnter: (batch) => gsap.from(batch, {
            y: 16, opacity: .55, duration: .5, stagger: .055, ease: 'power2.out', clearProps: 'transform,opacity',
          }),
        })

        const workflow = root.querySelector('.workflow-showcase .workflow')
        if (workflow) {
          gsap.fromTo(workflow, { '--workflow-progress': 0 }, {
            '--workflow-progress': 1, ease: 'none',
            scrollTrigger: { trigger: workflow, start: 'top 86%', end: 'bottom 65%', scrub: true },
          })
        }

        const hero = root.querySelector('.marketing-hero .device-preview')
        if (hero) {
          gsap.from(hero, { y: 14, opacity: .78, duration: .65, clearProps: 'transform,opacity' })
          gsap.to(hero, {
            y: 18, ease: 'none',
            scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true },
          })
        }
      })
    }
    function updateMotion() {
      if (!preference.matches && !loading) {
        loading = true
        void start().catch(() => { /* Content stays visible if animation assets cannot load. */ })
      }
    }
    updateMotion()
    preference.addEventListener('change', updateMotion)
    return () => {
      cancelled = true
      preference.removeEventListener('change', updateMotion)
      cleanup?.()
    }
  }, [container])
}
