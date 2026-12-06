import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Laptop, RotateCw, Smartphone, Tablet } from 'lucide-react'
import { devices, type Device } from './devices'
import './product-marketing.css'
import './device-showcase.css'

const deviceIcons = { laptop: Laptop, tablet: Tablet, phone: Smartphone }

function DeviceStage({ home, selected, priority = false }: { home: string; selected: Device | 'all'; priority?: boolean }) {
  const stage = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [ready, setReady] = useState(false)
  const [turns, setTurns] = useState(0)
  const [lidClosed, setLidClosed] = useState(false)
  const [motionAllowed, setMotionAllowed] = useState(false)
  const all = selected === 'all'

  useEffect(() => {
    const frame = stage.current
    const surface = canvas.current
    if (!frame || !surface || !('IntersectionObserver' in window)) return
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    let active = true
    let stop: (() => void) | undefined
    let timer = 0
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || motion.matches) return
      observer.disconnect()
      timer = window.setTimeout(() => {
        if (motion.matches) return
        void import('./device-scene').then(({ mountDevices }) => {
          if (!active) return
          stop = mountDevices(frame, surface, home, (rendered) => {
            if (active) setReady(rendered)
          })
        }).catch(() => { /* The same screenshots remain available without WebGL. */ })
      }, priority ? 180 : 80)
    })
    const updateMotion = () => setMotionAllowed(!motion.matches)
    updateMotion()
    motion.addEventListener('change', updateMotion)
    observer.observe(frame)
    return () => {
      active = false
      motion.removeEventListener('change', updateMotion)
      observer.disconnect()
      window.clearTimeout(timer)
      stop?.()
    }
  }, [home, priority])

  useEffect(() => {
    stage.current?.dispatchEvent(new Event('devicechange'))
  }, [selected, turns, lidClosed])

  return (
    <figure className="device-preview">
      <div className="device-stage" ref={stage} data-device={selected} data-ready={ready} data-rotation={turns} data-lid={lidClosed ? 'closed' : 'open'}>
        <div className="device-glow" aria-hidden="true" />
        <div className="device-fallback">
          {devices.filter(({ id }) => all || id === selected).map((device) => (
            <div className={`device-frame device-frame-${device.id}`} key={device.id}>
              <img src={home + 'screenshots/' + device.file} alt={`PeakSuite ${device.context.toLowerCase()} screenshot. ${device.description}`} width={device.width} height={device.height}
                loading={priority ? 'eager' : 'lazy'} fetchPriority={priority && device.id === 'laptop' ? 'high' : undefined} />
            </div>
          ))}
        </div>
        <canvas ref={canvas} aria-hidden="true" />
        {all && <span className="device-callout"><Laptop size={17} aria-hidden="true" /> Same workspace. Three screen sizes.</span>}
      </div>
      <figcaption className="device-caption">
        <span>Actual PeakSuite screens <span aria-hidden="true">·</span> Demo data</span>
        {ready && motionAllowed && <div className="device-controls">
          {!all && selected === 'laptop' && <button type="button" onClick={() => setLidClosed(!lidClosed)}>{lidClosed ? 'Open lid' : 'Close lid'}</button>}
          <button type="button" onClick={() => setTurns(turns + 1)}>Rotate 360° <RotateCw size={14} aria-hidden="true" /></button>
        </div>}
      </figcaption>
    </figure>
  )
}

export function DeviceHero({ home }: { home: string }) {
  return <DeviceStage home={home} selected="all" priority />
}

export function DeviceShowcase({ home, detail = false }: { home: string; detail?: boolean }) {
  const [selected, setSelected] = useState<Device>('laptop')
  const current = devices.find(({ id }) => id === selected) ?? devices[0]
  const Heading = detail ? 'h1' : 'h2'

  return (
    <section id="devices" className="section-wrap section-rule device-showcase" aria-labelledby="device-title">
      <div className="device-showcase-copy">
        <p className="eyebrow">Responsive web experience</p>
        <Heading id="device-title">One workspace across three screens.</Heading>
        <div className="device-options" role="group" aria-label="Select a preview device">
          {devices.map(({ id, label }) => {
            const DeviceIcon = deviceIcons[id]
            return <button type="button" key={id} aria-pressed={selected === id} onClick={() => setSelected(id)}><DeviceIcon size={18} aria-hidden="true" />{label}</button>
          })}
        </div>
        <div className="device-copy" aria-live="polite"><h3>{current.context}</h3><p>{current.description}</p></div>
        {detail
          ? <a className="hero-tour-link" href={home + '#features'}>Explore platform features <ArrowUpRight size={16} aria-hidden="true" /></a>
          : <a className="hero-tour-link" href={home + 'showcase/'}>Open product showcase <ArrowUpRight size={16} aria-hidden="true" /></a>}
      </div>
      <DeviceStage home={home} selected={selected} />
    </section>
  )
}
