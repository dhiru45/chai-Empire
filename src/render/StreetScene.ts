import * as THREE from 'three'
import type { SceneModel } from '../sim/selectors/service'

/**
 * The Tier-0 street: a low-poly chai cart on a roadside, pooled customer
 * figures, day/night lighting driven by sim minutes, and light rain when the
 * sim says so. Pure presentation — reads SceneModel, never touches the sim.
 *
 * Budget: ~40 draw calls, < 10k triangles, no textures (vertex colors and
 * flat materials only), no per-frame allocations after construction.
 */

const CUSTOMER_POOL_SIZE = 8
const QUEUE_START = new THREE.Vector3(1.15, 0, 1.7)
const QUEUE_STEP = new THREE.Vector3(0.62, 0, 0.5)
const ENTER_POINT = new THREE.Vector3(7.5, 0, 3.2)
const EXIT_POINT = new THREE.Vector3(-7.5, 0, 3.6)
const WALK_SPEED = 2.2 // units/sec

const PALETTE = {
  ground: 0x8a6f47,
  road: 0x3c3a38,
  sidewalk: 0x9a8a70,
  cartBase: 0xa0522d,
  cartTop: 0xc46a2b,
  canopy: 0xe8722a,
  canopyTrim: 0xf5c842,
  wheel: 0x4a3520,
  kettle: 0xd9d0c1,
  brick: 0x7a4a35,
  building: [0xc9a86b, 0xb87f5f, 0xa8926b, 0x99756a],
  tree: 0x4d7c3a,
  trunk: 0x6b4a2b,
  skinTones: [0xc68642, 0x8d5524, 0xe0ac69, 0xa96f3d],
  shirts: [0x2e86ab, 0xc0392b, 0x27ae60, 0x8e44ad, 0xd68910, 0x16a085, 0xaf601a, 0x5d6d7e],
} as const

type FigureState = 'hidden' | 'entering' | 'queued' | 'leaving'

interface Figure {
  group: THREE.Group
  emote: THREE.Sprite
  emoteTtl: number
  state: FigureState
  customerId: string | null
  target: THREE.Vector3
}

function makeEmoteTexture(emoji: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d')!
  ctx.font = '48px serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(emoji, 32, 34)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export class StreetScene {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera: THREE.PerspectiveCamera
  private sun: THREE.DirectionalLight
  private hemi: THREE.HemisphereLight
  private bulb: THREE.PointLight
  private figures: Figure[] = []
  private rain: THREE.Points
  private rainVelocity: Float32Array
  private happyTex: THREE.CanvasTexture
  private sadTex: THREE.CanvasTexture
  private steam: THREE.Mesh[] = []
  private wheels: THREE.Mesh[] = []
  private stallExtras: THREE.Group = new THREE.Group()
  private staffFigure: THREE.Group = new THREE.Group()
  private lastTier: 0 | 1 = 0
  private lastStaffed = false
  private zoom = 1
  private orbit = 0
  private pointers = new Map<number, { x: number; y: number }>()
  private pinchDist = 0
  private elapsed = 0
  private disposed = false
  private canvas: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: dpr < 2,
      powerPreference: 'high-performance',
    })
    this.renderer.setPixelRatio(dpr)
    this.renderer.outputColorSpace = THREE.SRGBColorSpace

    this.scene.fog = new THREE.Fog(0xf2d8b0, 18, 42)
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 60)

    this.hemi = new THREE.HemisphereLight(0xfff3dd, 0x6b4a2b, 0.9)
    this.scene.add(this.hemi)
    this.sun = new THREE.DirectionalLight(0xffffff, 1.4)
    this.sun.position.set(6, 10, 4)
    this.scene.add(this.sun)
    this.bulb = new THREE.PointLight(0xffb347, 0, 6, 2)
    this.bulb.position.set(0, 2.4, 0.4)
    this.scene.add(this.bulb)

    this.buildEnvironment()
    this.buildCart()
    this.happyTex = makeEmoteTexture('😊')
    this.sadTex = makeEmoteTexture('😠')
    this.buildFigures()
    const rainBuilt = this.buildRain()
    this.rain = rainBuilt.points
    this.rainVelocity = rainBuilt.velocity

    canvas.addEventListener('pointerdown', this.onPointerDown)
    canvas.addEventListener('pointermove', this.onPointerMove)
    canvas.addEventListener('pointerup', this.onPointerUp)
    canvas.addEventListener('pointercancel', this.onPointerUp)
    canvas.addEventListener('wheel', this.onWheel, { passive: false })
  }

  // ---------------------------------------------------------------- build

  private mat(color: number): THREE.MeshLambertMaterial {
    return new THREE.MeshLambertMaterial({ color })
  }

  private box(
    w: number,
    h: number,
    d: number,
    color: number,
    x: number,
    y: number,
    z: number,
    parent: THREE.Object3D,
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.mat(color))
    mesh.position.set(x, y, z)
    parent.add(mesh)
    return mesh
  }

  private buildEnvironment(): void {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), this.mat(PALETTE.ground))
    ground.rotation.x = -Math.PI / 2
    ground.position.y = -0.01
    this.scene.add(ground)

    const road = new THREE.Mesh(new THREE.PlaneGeometry(60, 4.4), this.mat(PALETTE.road))
    road.rotation.x = -Math.PI / 2
    road.position.set(0, 0, 5.6)
    this.scene.add(road)

    const sidewalk = new THREE.Mesh(new THREE.PlaneGeometry(60, 2.4), this.mat(PALETTE.sidewalk))
    sidewalk.rotation.x = -Math.PI / 2
    sidewalk.position.set(0, 0.005, 2.6)
    this.scene.add(sidewalk)

    // Backdrop buildings — the street the empire will one day transform.
    const heights = [3.2, 4.4, 2.8, 3.8, 3.0]
    for (let i = 0; i < heights.length; i++) {
      const h = heights[i]!
      const color = PALETTE.building[i % PALETTE.building.length]!
      this.box(3.4, h, 2.4, color, -8 + i * 4.2, h / 2, -4.6, this.scene)
    }
    // Trees flanking the cart.
    for (const x of [-4.6, 4.6]) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 1.1, 6), this.mat(PALETTE.trunk))
      trunk.position.set(x, 0.55, -1.4)
      this.scene.add(trunk)
      const crown = new THREE.Mesh(new THREE.ConeGeometry(1.0, 1.8, 7), this.mat(PALETTE.tree))
      crown.position.set(x, 2.0, -1.4)
      this.scene.add(crown)
    }
  }

  private buildCart(): void {
    const cart = new THREE.Group()
    this.box(2.2, 0.85, 1.1, PALETTE.cartBase, 0, 0.75, 0, cart) // body
    this.box(2.4, 0.1, 1.3, PALETTE.cartTop, 0, 1.25, 0, cart) // counter top
    for (const x of [-0.85, 0.85]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.12, 10), this.mat(PALETTE.wheel))
      wheel.rotation.x = Math.PI / 2
      wheel.position.set(x, 0.34, 0.62)
      cart.add(wheel)
      this.wheels.push(wheel)
    }
    for (const x of [-1.05, 1.05]) {
      this.box(0.07, 1.5, 0.07, PALETTE.trunk, x, 2.05, 0, cart)
    }
    this.box(2.6, 0.09, 1.5, PALETTE.canopy, 0, 2.85, 0, cart) // canopy
    this.box(2.6, 0.12, 0.16, PALETTE.canopyTrim, 0, 2.78, 0.72, cart) // trim
    // Kettle: the heart of the operation.
    const kettle = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), this.mat(PALETTE.kettle))
    kettle.position.set(-0.6, 1.48, 0.1)
    cart.add(kettle)
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.34, 6), this.mat(PALETTE.kettle))
    spout.rotation.z = Math.PI / 3.2
    spout.position.set(-0.32, 1.56, 0.1)
    cart.add(spout)
    // Steam puffs above the kettle (animated in update()).
    const steamMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 })
    for (let i = 0; i < 3; i++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), steamMat.clone())
      puff.position.set(-0.6, 1.85 + i * 0.22, 0.1)
      cart.add(puff)
      this.steam.push(puff)
    }
    // Glass rack.
    for (let i = 0; i < 4; i++) {
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.14, 6), this.mat(0xd9b98a))
      glass.position.set(0.25 + i * 0.16, 1.37, 0.22)
      cart.add(glass)
    }

    // Tier 1 "fixed stall" dressing — a brick base under the (now static)
    // cart and a hanging signboard. Hidden until the player upgrades.
    this.box(2.3, 0.4, 1.15, PALETTE.brick, 0, 0.2, 0, this.stallExtras)
    const sign = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.4, 0.05), this.mat(PALETTE.canopyTrim))
    sign.position.set(0, 2.35, 0.74)
    this.stallExtras.add(sign)
    this.stallExtras.visible = false
    cart.add(this.stallExtras)

    // A staff member behind the counter, visible once hired.
    const shirt = this.mat(0x2e7d5b)
    const staffBody = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.85, 8), shirt)
    staffBody.position.set(0, 0.62, -0.35)
    this.staffFigure.add(staffBody)
    const staffHead = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 7), this.mat(PALETTE.skinTones[2]!))
    staffHead.position.set(0, 1.28, -0.35)
    this.staffFigure.add(staffHead)
    this.staffFigure.visible = false
    cart.add(this.staffFigure)

    this.scene.add(cart)
  }

  private buildFigures(): void {
    for (let i = 0; i < CUSTOMER_POOL_SIZE; i++) {
      const group = new THREE.Group()
      const shirt = PALETTE.shirts[i % PALETTE.shirts.length]!
      const skin = PALETTE.skinTones[i % PALETTE.skinTones.length]!
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.85, 8), this.mat(shirt))
      body.position.y = 0.62
      group.add(body)
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 7), this.mat(skin))
      head.position.y = 1.28
      group.add(head)
      const emote = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: this.happyTex, transparent: true, depthTest: false }),
      )
      emote.scale.set(0.55, 0.55, 1)
      emote.position.y = 1.85
      emote.visible = false
      group.add(emote)
      group.visible = false
      this.scene.add(group)
      this.figures.push({
        group,
        emote,
        emoteTtl: 0,
        state: 'hidden',
        customerId: null,
        target: new THREE.Vector3(),
      })
    }
  }

  private buildRain(): { points: THREE.Points; velocity: Float32Array } {
    const count = 320
    const positions = new Float32Array(count * 3)
    const velocity = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 24
      positions[i * 3 + 1] = Math.random() * 10
      positions[i * 3 + 2] = (Math.random() - 0.5) * 16
      velocity[i] = 7 + Math.random() * 5
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    const points = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: 0xaaccee, size: 0.05, transparent: true, opacity: 0.7 }),
    )
    points.visible = false
    this.scene.add(points)
    return { points, velocity }
  }

  // ------------------------------------------------------------- controls

  private onPointerDown = (e: PointerEvent): void => {
    this.canvas.setPointerCapture(e.pointerId)
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()]
      this.pinchDist = Math.hypot(a!.x - b!.x, a!.y - b!.y)
    }
  }

  private onPointerMove = (e: PointerEvent): void => {
    const prev = this.pointers.get(e.pointerId)
    if (!prev) return
    if (this.pointers.size === 2) {
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      const [a, b] = [...this.pointers.values()]
      const dist = Math.hypot(a!.x - b!.x, a!.y - b!.y)
      if (this.pinchDist > 0) {
        this.zoom = THREE.MathUtils.clamp(this.zoom * (this.pinchDist / dist), 0.55, 1.9)
      }
      this.pinchDist = dist
    } else {
      const dx = e.clientX - prev.x
      this.orbit = THREE.MathUtils.clamp(this.orbit - dx * 0.004, -0.55, 0.55)
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    }
  }

  private onPointerUp = (e: PointerEvent): void => {
    this.pointers.delete(e.pointerId)
    this.pinchDist = 0
  }

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault()
    this.zoom = THREE.MathUtils.clamp(this.zoom * (1 + Math.sign(e.deltaY) * 0.08), 0.55, 1.9)
  }

  // --------------------------------------------------------------- update

  resize(width: number, height: number): void {
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
  }

  /** Show a brief emote above a customer's head (driven by SimEvents). */
  emote(customerId: string, kind: 'happy' | 'sad'): void {
    const fig = this.figures.find((f) => f.customerId === customerId)
    if (!fig) return
    const mat = fig.emote.material
    mat.map = kind === 'happy' ? this.happyTex : this.sadTex
    mat.needsUpdate = true
    fig.emote.visible = true
    fig.emoteTtl = 1.4
  }

  update(model: SceneModel, dtSec: number): void {
    if (this.disposed) return
    this.elapsed += dtSec
    this.syncQueue(model)
    this.updateFigures(dtSec)
    this.updateLighting(model)
    this.updateWeather(model, dtSec)
    if (model.tier !== this.lastTier) {
      this.lastTier = model.tier
      this.stallExtras.visible = model.tier >= 1
      for (const wheel of this.wheels) wheel.visible = model.tier < 1
    }
    if (model.staffed !== this.lastStaffed) {
      this.lastStaffed = model.staffed
      this.staffFigure.visible = model.staffed
    }
    for (let i = 0; i < this.steam.length; i++) {
      const puff = this.steam[i]!
      const t = (this.elapsed * 0.7 + i * 0.33) % 1
      puff.position.y = 1.8 + t * 0.7
      ;(puff.material as THREE.MeshBasicMaterial).opacity = 0.35 * (1 - t)
    }

    const dist = 8.6 * this.zoom
    const angle = this.orbit
    this.camera.position.set(
      Math.sin(angle) * dist,
      3.4 + 2.6 * this.zoom,
      Math.cos(angle) * dist,
    )
    this.camera.lookAt(0, 1.15, 0.6)
    this.renderer.render(this.scene, this.camera)
  }

  private syncQueue(model: SceneModel): void {
    const inQueue = new Set(model.queue.map((q) => q.customerId))
    // Figures whose customer left the queue walk away.
    for (const fig of this.figures) {
      if (fig.customerId && (fig.state === 'queued' || fig.state === 'entering')) {
        if (!inQueue.has(fig.customerId)) {
          fig.state = 'leaving'
          fig.target.copy(EXIT_POINT)
        }
      }
    }
    // Assign figures to new queue members and set slot targets.
    model.queue.forEach((entry, slot) => {
      let fig = this.figures.find((f) => f.customerId === entry.customerId)
      if (!fig) {
        fig = this.figures.find((f) => f.state === 'hidden')
        if (!fig) return // pool exhausted; sim queue cap keeps this rare
        fig.customerId = entry.customerId
        fig.state = 'entering'
        fig.group.position.copy(ENTER_POINT)
        fig.group.visible = true
      }
      fig.target.set(
        QUEUE_START.x + QUEUE_STEP.x * slot,
        0,
        QUEUE_START.z + QUEUE_STEP.z * slot,
      )
      if (fig.state !== 'leaving') fig.state = slot === 0 ? 'queued' : 'queued'
    })
  }

  private updateFigures(dtSec: number): void {
    for (const fig of this.figures) {
      if (fig.state === 'hidden') continue
      const pos = fig.group.position
      const dir = fig.target.clone().sub(pos)
      dir.y = 0
      const distance = dir.length()
      if (distance > 0.04) {
        dir.normalize()
        pos.addScaledVector(dir, Math.min(distance, WALK_SPEED * dtSec))
        fig.group.rotation.y = Math.atan2(dir.x, dir.z)
        // Walk bob.
        pos.y = Math.abs(Math.sin(this.elapsed * 9)) * 0.05
      } else {
        pos.y = 0
        fig.group.rotation.y = Math.atan2(-pos.x, -pos.z) // face the cart
        if (fig.state === 'leaving') {
          fig.state = 'hidden'
          fig.customerId = null
          fig.group.visible = false
          fig.emote.visible = false
        }
      }
      if (fig.emoteTtl > 0) {
        fig.emoteTtl -= dtSec
        if (fig.emoteTtl <= 0) fig.emote.visible = false
      }
    }
  }

  /** Warm dawn → bright noon → orange dusk, bulb on for the last stretch. */
  private updateLighting(model: SceneModel): void {
    const t = THREE.MathUtils.clamp((model.minuteOfDay - 360) / 900, 0, 1) // 0=06:00, 1=21:00
    const daylight = Math.sin(t * Math.PI) // 0 at open/close, 1 midday
    const duskWarmth = Math.max(0, 1 - daylight * 1.6)
    this.sun.intensity = 0.25 + daylight * 1.3
    this.sun.color.setHSL(0.09 + 0.04 * daylight, 0.7, 0.55 + 0.25 * daylight)
    this.sun.position.set(Math.cos(t * Math.PI) * 8, 2.5 + daylight * 8, 4)
    this.hemi.intensity = 0.45 + daylight * 0.55
    this.bulb.intensity = duskWarmth * 1.6
    const sky = new THREE.Color().setHSL(0.08 + 0.48 * daylight, 0.5, 0.28 + 0.42 * daylight)
    this.scene.background = sky
    if (this.scene.fog instanceof THREE.Fog) this.scene.fog.color.copy(sky)
  }

  private updateWeather(model: SceneModel, dtSec: number): void {
    const raining = model.weather === 'rain' && model.phase === 'service'
    this.rain.visible = raining
    if (!raining) return
    const positions = this.rain.geometry.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < positions.count; i++) {
      let y = positions.getY(i) - this.rainVelocity[i]! * dtSec
      if (y < 0) y = 10
      positions.setY(i, y)
    }
    positions.needsUpdate = true
  }

  dispose(): void {
    this.disposed = true
    this.canvas.removeEventListener('pointerdown', this.onPointerDown)
    this.canvas.removeEventListener('pointermove', this.onPointerMove)
    this.canvas.removeEventListener('pointerup', this.onPointerUp)
    this.canvas.removeEventListener('pointercancel', this.onPointerUp)
    this.canvas.removeEventListener('wheel', this.onWheel)
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        obj.geometry.dispose()
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
        mats.forEach((m) => m.dispose())
      }
    })
    this.happyTex.dispose()
    this.sadTex.dispose()
    this.renderer.dispose()
  }
}
