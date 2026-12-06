import {
  AmbientLight, BoxGeometry, CanvasTexture, DirectionalLight, Group, InstancedMesh, Matrix4,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene,
  SRGBColorSpace, TextureLoader, WebGLRenderer,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { devices } from './devices'

export function mountDevices(frame: HTMLDivElement, canvas: HTMLCanvasElement, base: string, ready: (value: boolean) => void) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
  const scene = new Scene()
  const camera = new PerspectiveCamera(34, 1, 0.1, 45)
  const key = new DirectionalLight(0xf4eeff, 3.2)
  const rim = new DirectionalLight(0x9c7bff, 4.3)
  key.position.set(-4, 6, 7)
  rim.position.set(4, 3, -4)
  scene.add(key, rim, new AmbientLight(0xd9deff, 1.9))

  const metal = new MeshStandardMaterial({ color: 0x77728e, metalness: 0.64, roughness: 0.28 })
  const glass = new MeshStandardMaterial({ color: 0x131122, metalness: 0.26, roughness: 0.29 })
  const keysMaterial = new MeshStandardMaterial({ color: 0x292638, roughness: 0.66 })
  const trackpadMaterial = new MeshStandardMaterial({ color: 0x615c76, metalness: 0.35, roughness: 0.36 })
  const cameraMaterial = new MeshBasicMaterial({ color: 0x51466b })
  const materials = [metal, glass, keysMaterial, trackpadMaterial, cameraMaterial]
  const geometries: (BoxGeometry | RoundedBoxGeometry | PlaneGeometry)[] = []

  function rounded(width: number, height: number, depth: number, radius: number) {
    const geometry = new RoundedBoxGeometry(width, height, depth, 3, radius)
    geometries.push(geometry)
    return geometry
  }

  const shadowSurface = document.createElement('canvas')
  shadowSurface.width = shadowSurface.height = 64
  const context = shadowSurface.getContext('2d')
  if (context) {
    const fade = context.createRadialGradient(32, 32, 0, 32, 32, 32)
    fade.addColorStop(0, '#070410bb')
    fade.addColorStop(1, '#07041000')
    context.fillStyle = fade
    context.fillRect(0, 0, 64, 64)
  }
  const shadowTexture = new CanvasTexture(shadowSurface)
  const shadowMaterial = new MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false })
  const shadowShape = new PlaneGeometry(1, 1)
  geometries.push(shadowShape)

  let disposed = false
  let texturesReady = 0
  let announced = false
  let failed = false
  const loader = new TextureLoader()
  const models = devices.map((device) => {
    const laptop = device.id === 'laptop'
    const tablet = device.id === 'tablet'
    const width = laptop ? 4.4 : tablet ? 2.73 : 1.21
    const displayWidth = width - (laptop ? 0.19 : 0.13)
    const displayHeight = displayWidth * device.height / device.width
    const height = displayHeight + (laptop ? 0.20 : 0.17)
    const group = new Group()
    const lid = new Group()
    const front = new Mesh(rounded(width, height, laptop ? 0.105 : 0.155, 0.075), metal)
    const frameMesh = new Mesh(rounded(width - 0.045, height - 0.04, 0.038, 0.055), glass)
    const screenShape = new PlaneGeometry(displayWidth, displayHeight)
    geometries.push(screenShape)
    const screenMaterial = new MeshBasicMaterial({ color: 0xffffff })
    const texture = loader.load(base + 'screenshots/' + device.file, (loaded) => {
      if (disposed) return
      loaded.colorSpace = SRGBColorSpace
      screenMaterial.map = loaded
      screenMaterial.needsUpdate = true
      texturesReady += 1
      schedule()
    }, undefined, () => {
      failed = true
      if (!disposed) ready(false)
    })
    const screen = new Mesh(screenShape, screenMaterial)
    const lens = new Mesh(rounded(0.059, 0.030, 0.015, 0.007), cameraMaterial)
    const center = laptop ? height / 2 : 0
    const frontDepth = laptop ? 0.05 : 0.078
    front.position.y = center
    frameMesh.position.set(0, center, frontDepth)
    screen.position.set(0, center, frontDepth + 0.022)
    lens.position.set(0, center + height / 2 - 0.044, frontDepth + 0.025)
    lid.add(front, frameMesh, screen, lens)
    if (laptop) {
      const deck = new Mesh(rounded(4.47, 0.155, 2.64, 0.075), metal)
      deck.position.set(0, -height / 2 - 0.08, 0.54)
      lid.position.set(0, -height / 2, -0.72)
      lid.rotation.x = 0.68
      const keyShape = rounded(0.25, 0.032, 0.16, 0.012)
      const keyboard = new InstancedMesh(keyShape, keysMaterial, 78)
      const transform = new Matrix4()
      for (let index = 0; index < keyboard.count; index++) {
        keyboard.setMatrixAt(index, transform.makeTranslation((index % 13 - 6) * 0.29, deck.position.y + 0.086, Math.floor(index / 13) * 0.19 - 0.44))
      }
      const trackpad = new Mesh(rounded(1.36, 0.013, 0.57, 0.006), trackpadMaterial)
      trackpad.position.set(0, deck.position.y + 0.079, 1.34)
      group.add(deck, keyboard, trackpad)
    } else {
      const sideButton = new Mesh(rounded(0.035, tablet ? 0.32 : 0.22, 0.06, 0.01), metal)
      sideButton.position.set(width / 2, height * 0.28, 0)
      group.add(sideButton)
    }
    group.add(lid)
    const shadow = new Mesh(shadowShape, shadowMaterial)
    shadow.rotation.x = -Math.PI / 2
    shadow.position.y = -1.57
    shadow.scale.set(laptop ? 6.3 : 3.5, laptop ? 4.3 : 2.5, 1)
    scene.add(shadow, group)
    return { group, shadow, lid, texture, screenMaterial, id: device.id }
  })

  let viewportVisible = true
  let frameId = 0
  let lastDraw = 0
  let start = 0
  let dragStart: number | null = null
  let dragBase = 0
  let drag = 0
  let hoverX = 0
  let hoverY = 0
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')

  function draw(time: number) {
    frameId = 0
    if (disposed || failed || !viewportVisible || texturesReady !== models.length) return
    if (time - lastDraw < 26) { schedule(); return }
    lastDraw = time
    if (!start) start = time
    const bounds = frame.getBoundingClientRect()
    const motion = !reduced.matches
    const progress = Math.min(1, Math.max(0, -bounds.top / Math.max(bounds.height, 1)))
    const multi = frame.dataset.device === 'all'
    const narrow = bounds.width < 620
    const rotation = Number(frame.dataset.rotation) * Math.PI * 2
    const mix = motion && announced ? 0.13 : 1
    models.forEach(({ group, shadow, lid, id }, index) => {
      const selected = multi || id === frame.dataset.device
      const laptop = id === 'laptop'
      const position = multi
        ? laptop ? [0, narrow ? 0.52 : 0.08, -0.52] : id === 'tablet' ? [narrow ? 1.48 : 3.19, narrow ? -0.64 : -0.42, 0.05] : [narrow ? -1.71 : -2.91, narrow ? -0.76 : -0.56, 0.38]
        : [0, laptop ? 0.03 : -0.08, 0]
      const scale = selected ? (multi && !laptop ? (narrow ? (id === 'tablet' ? 0.49 : 0.54) : 0.74) : 1) : 0
      const bob = motion ? Math.sin((time - start) / 1350 + index) * 0.037 : 0
      const y = position[1] + bob
      group.position.lerp({ x: position[0], y, z: position[2] }, mix)
      group.scale.setScalar(group.scale.x + (scale - group.scale.x) * mix)
      group.visible = group.scale.x > 0.009
      shadow.visible = group.visible
      shadow.position.x = group.position.x
      shadow.position.z = group.position.z + 0.55
      const tilt = multi ? (laptop ? -0.09 : id === 'tablet' ? -0.28 : 0.24) : -0.19
      const aim = tilt + (motion ? hoverX * 0.19 + drag + rotation + progress * 0.15 : 0)
      group.rotation.y += (aim - group.rotation.y) * mix
      const pitch = 0.12 + (motion ? hoverY * 0.12 + progress * 0.16 : 0)
      group.rotation.x += (pitch - group.rotation.x) * mix
      group.rotation.z = multi && !laptop ? (id === 'phone' ? 0.12 : -0.10) : 0
      if (laptop) lid.rotation.x += ((frame.dataset.lid === 'closed' ? 1.54 : -0.13) - lid.rotation.x) * (motion ? 0.10 : 1)
    })
    camera.position.y = 0.16 + (motion ? progress * 0.28 : 0)
    camera.lookAt(0, -0.06, 0)
    renderer.render(scene, camera)
    if (!announced) {
      announced = true
      ready(true)
    }
    if (motion) schedule()
  }

  function schedule() {
    if (!frameId && !disposed && viewportVisible) frameId = requestAnimationFrame(draw)
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = frame
    if (!width || !height) return
    const aspect = width / height
    const multi = frame.dataset.device === 'all'
    camera.aspect = aspect
    camera.position.z = multi ? Math.max(7.2, (width < 620 ? 10.1 : 13.2) / aspect) : Math.max(6.5, 7.9 / aspect)
    camera.updateProjectionMatrix()
    renderer.setSize(width, height, false)
    schedule()
  }

  function pointerMove(event: PointerEvent) {
    const bounds = frame.getBoundingClientRect()
    hoverX = ((event.clientX - bounds.left) / bounds.width - 0.5) * 2
    hoverY = ((event.clientY - bounds.top) / bounds.height - 0.5) * 2
    if (dragStart !== null) drag = dragBase + (event.clientX - dragStart) / bounds.width * Math.PI * 2
    schedule()
  }
  function pointerDown(event: PointerEvent) {
    if (event.button !== 0 || reduced.matches) return
    dragStart = event.clientX
    dragBase = drag
    frame.setPointerCapture(event.pointerId)
  }
  function pointerEnd() { dragStart = null }
  function pointerLeave() { hoverX = 0; hoverY = 0; schedule() }
  function contextLost() { failed = true; ready(false) }

  const sizeObserver = new ResizeObserver(resize)
  sizeObserver.observe(frame)
  const visibility = new IntersectionObserver(([entry]) => {
    viewportVisible = entry.isIntersecting
    if (viewportVisible) schedule()
  })
  visibility.observe(frame)
  frame.addEventListener('pointermove', pointerMove)
  frame.addEventListener('pointerdown', pointerDown)
  frame.addEventListener('pointerup', pointerEnd)
  frame.addEventListener('pointercancel', pointerEnd)
  frame.addEventListener('pointerleave', pointerLeave)
  frame.addEventListener('devicechange', resize)
  canvas.addEventListener('webglcontextlost', contextLost)
  reduced.addEventListener('change', schedule)
  resize()

  return () => {
    disposed = true
    sizeObserver.disconnect()
    visibility.disconnect()
    cancelAnimationFrame(frameId)
    frame.removeEventListener('pointermove', pointerMove)
    frame.removeEventListener('pointerdown', pointerDown)
    frame.removeEventListener('pointerup', pointerEnd)
    frame.removeEventListener('pointercancel', pointerEnd)
    frame.removeEventListener('pointerleave', pointerLeave)
    frame.removeEventListener('devicechange', resize)
    canvas.removeEventListener('webglcontextlost', contextLost)
    reduced.removeEventListener('change', schedule)
    for (const { texture, screenMaterial } of models) { texture.dispose(); screenMaterial.dispose() }
    for (const material of [...materials, shadowMaterial]) material.dispose()
    for (const geometry of geometries) geometry.dispose()
    shadowTexture.dispose()
    renderer.dispose()
  }
}
