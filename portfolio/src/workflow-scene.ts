import {
  AmbientLight, BoxGeometry, DirectionalLight, Group, Mesh, MeshStandardMaterial,
  PerspectiveCamera, Scene, WebGLRenderer,
} from 'three'

export function mountWorkflowScene(canvas: HTMLCanvasElement) {
  const frame = canvas.parentElement!
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75))
  const scene = new Scene()
  const camera = new PerspectiveCamera(36, 1, 0.1, 50)
  camera.position.z = 9
  const cards = new Group()
  scene.add(cards, new AmbientLight(0xffffff, 2))
  const light = new DirectionalLight(0xdde9ff, 3)
  light.position.set(-3, 5, 6)
  scene.add(light)

  const paper = new BoxGeometry(2.1, 1.48, 0.09)
  const rule = new BoxGeometry(1, 0.045, 0.012)
  const label = new BoxGeometry(0.47, 0.18, 0.012)
  const ink = new MeshStandardMaterial({ color: 0x334991 })
  const accent = new MeshStandardMaterial({ color: 0x2450ca })
  const paperMaterials = [0xaac7ff, 0xd2deff, 0xf5f6ff].map((color) => new MeshStandardMaterial({ color, roughness: 0.44 }))
  const sheets = paperMaterials.map((material, index) => {
    const sheet = new Group()
    sheet.position.set(index * 0.55 - 0.55, index * -0.37 + 0.37, index * 0.37)
    sheet.add(new Mesh(paper, material))
    const heading = new Mesh(label, accent)
    heading.position.set(-0.55, 0.43, 0.052)
    sheet.add(heading)
    for (let row = 0; row < 3; row++) {
      const line = new Mesh(rule, ink)
      line.scale.x = 1.44 - row * 0.22
      line.position.set(-0.08 - row * 0.11, 0.09 - row * 0.22, 0.052)
      sheet.add(line)
    }
    cards.add(sheet)
    return sheet
  })

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let animation = 0
  function render() {
    animation = 0
    const bounds = frame.getBoundingClientRect()
    if (!bounds.width || !bounds.height) return
    const progress = motion.matches ? 0.5 : Math.min(1, Math.max(0, (window.innerHeight - bounds.top) / (window.innerHeight + bounds.height)))
    cards.rotation.set(0.17 + progress * 0.28, -0.5 + progress * 0.83, -0.2 + progress * 0.18)
    const step = Number(frame.dataset.step)
    sheets.forEach((sheet, index) => {
      sheet.position.y = (index - 1) * (-0.54 + progress * 0.23) + (index === step ? 0.28 : 0)
      sheet.position.z = index * 0.37 + (index === step ? 0.45 : 0)
    })
    renderer.render(scene, camera)
  }

  function schedule() {
    if (!animation) animation = requestAnimationFrame(render)
  }

  function resize() {
    camera.aspect = frame.clientWidth / Math.max(frame.clientHeight, 1)
    camera.updateProjectionMatrix()
    renderer.setSize(frame.clientWidth, frame.clientHeight, false)
    schedule()
  }

  const observer = new ResizeObserver(resize)
  observer.observe(frame)
  window.addEventListener('scroll', schedule, { passive: true })
  frame.addEventListener('workflowstep', schedule)
  motion.addEventListener('change', schedule)
  frame.dataset.rendered = 'true'
  resize()
  return () => {
    window.removeEventListener('scroll', schedule)
    frame.removeEventListener('workflowstep', schedule)
    motion.removeEventListener('change', schedule)
    observer.disconnect()
    cancelAnimationFrame(animation)
    ;[paper, rule, label, ink, accent, ...paperMaterials].forEach((resource) => resource.dispose())
    renderer.dispose()
    delete frame.dataset.rendered
  }
}
