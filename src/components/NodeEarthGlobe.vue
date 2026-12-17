<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue'
import type { NodeData } from '@/stores/nodes'
import { Icon } from '@iconify/vue'
import {
  useDocumentVisibility,
  useElementSize,
  useElementVisibility,
  useRafFn,
} from '@vueuse/core'
import * as THREE from 'three'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import earthCloudsUrl from '@/assets/earth/earth-clouds.png'
import earthDayUrl from '@/assets/earth/earth-day.jpg'
import earthNightUrl from '@/assets/earth/earth-night.jpg'
import earthTopologyUrl from '@/assets/earth/earth-topology.png'
import earthWaterUrl from '@/assets/earth/earth-water.png'
import { useAppStore } from '@/stores/app'
import { useNodesStore } from '@/stores/nodes'
import { getApiAssetUrl } from '@/utils/api'
import { getCoordByCode, getCountryCodeFromRegion } from '@/utils/geoHelper'
import { formatBytesPerSecondSplit } from '@/utils/helper'

const props = defineProps<{
  nodes?: NodeData[]
}>()

const appStore = useAppStore()
const nodesStore = useNodesStore()

const displayNodes = computed(() => props.nodes ?? nodesStore.earthNodes)

const containerRef = ref<HTMLDivElement>()
const canvasRef = ref<HTMLCanvasElement>()
const { width: containerWidth, height: containerHeight } = useElementSize(containerRef)

const documentVisibility = useDocumentVisibility()
const elementVisible = useElementVisibility(containerRef)
const shouldRender = computed(() => documentVisibility.value === 'visible' && elementVisible.value)
const shouldAutoRotate = computed(() => appStore.earthViewMode !== 'earth-stop')

const GLOBE_RADIUS = 1
const MIN_PITCH = -0.7
const MAX_PITCH = 0.7
const DEFAULT_PITCH = 0.28
const DEFAULT_YAW = -2.42 // Faces Asia-Pacific (CN / HK / US-West)

let yaw = DEFAULT_YAW
let targetYaw = DEFAULT_YAW
let pitch = DEFAULT_PITCH
let targetPitch = DEFAULT_PITCH
let isPointerDown = false
let lastPointerX = 0
let lastPointerY = 0
let lastFrameTime = 0
let elapsedTime = 0

interface RegionCluster {
  code: string
  coord: [number, number]
  servers: number
  onlineServers: number
}

interface RegionRate {
  up: number
  down: number
}

interface PulseRingItem {
  mesh: THREE.Mesh
  material: THREE.MeshBasicMaterial
  phase: number
  speed: number
}

interface ArcPacketItem {
  curve: THREE.QuadraticBezierCurve3
  head: THREE.Mesh
  halo: THREE.Mesh
  speed: number
  offset: number
}

function clusterKey(c: RegionCluster) {
  return `${c.code}:${c.servers}:${c.onlineServers}`
}

const regionClusters = computed<RegionCluster[]>(() => {
  const map = new Map<string, RegionCluster>()
  for (const node of displayNodes.value) {
    const code = getCountryCodeFromRegion(node.region)
    if (!code)
      continue
    const coord = getCoordByCode(code)
    if (!coord)
      continue

    let entry = map.get(code)
    if (!entry) {
      entry = { code, coord, servers: 0, onlineServers: 0 }
      map.set(code, entry)
    }
    entry.servers += 1
    if (node.online)
      entry.onlineServers += 1
  }
  return Array.from(map.values()).sort((a, b) => b.servers - a.servers)
})

const regionRates = computed<Map<string, RegionRate>>(() => {
  const map = new Map<string, RegionRate>()
  for (const node of nodesStore.nodes) {
    if (!node.online)
      continue
    const code = getCountryCodeFromRegion(node.region)
    if (!code)
      continue
    let entry = map.get(code)
    if (!entry) {
      entry = { up: 0, down: 0 }
      map.set(code, entry)
    }
    entry.up += node.net_out || 0
    entry.down += node.net_in || 0
  }
  return map
})

const userCoord = computed<[number, number] | null>(() => {
  if (!appStore.visitorInfoCardEnabled)
    return null
  return getCoordByCode(appStore.visitorCountryCode)
})

const clusterOverlayEls = new Map<string, HTMLDivElement>()
const clusterOverlayRefBinders = new Map<string, (el: Element | ComponentPublicInstance | null) => void>()

function latLonToVec3([lat, lon]: [number, number], radius = GLOBE_RADIUS): THREE.Vector3 {
  const phi = (90 - lat) * (Math.PI / 180)
  const theta = (lon + 180) * (Math.PI / 180)
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta),
  )
}

function clampPitch(value: number): number {
  return Math.min(Math.max(value, MIN_PITCH), MAX_PITCH)
}

function getRenderSize() {
  const width = containerWidth.value || canvasRef.value?.clientWidth || 320
  const height = containerHeight.value || canvasRef.value?.clientHeight || width
  return { width, height }
}

// Three.js scene state
let renderer: THREE.WebGLRenderer | null = null
let scene: THREE.Scene | null = null
let camera: THREE.PerspectiveCamera | null = null
let globeRoot: THREE.Group | null = null
let dynamicGroup: THREE.Group | null = null
let earthMesh: THREE.Mesh | null = null
let cloudsMesh: THREE.Mesh | null = null
let atmosphereMesh: THREE.Mesh | null = null
let orbitGroup: THREE.Group | null = null
let satelliteMesh: THREE.Mesh | null = null
let ambientLight: THREE.AmbientLight | null = null
let dirLight: THREE.DirectionalLight | null = null

let texDay: THREE.Texture | null = null
let texNight: THREE.Texture | null = null
let texBump: THREE.Texture | null = null
let texWater: THREE.Texture | null = null
let texClouds: THREE.Texture | null = null

let pulseRings: PulseRingItem[] = []
let arcPackets: ArcPacketItem[] = []

const tempWorldPos = new THREE.Vector3()
const tempNormal = new THREE.Vector3()
const tempToCamera = new THREE.Vector3()
const tempProjected = new THREE.Vector3()

function createAtmosphereMaterial(hexColor: number, intensity: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    uniforms: {
      glowColor: { value: new THREE.Color(hexColor) },
      intensity: { value: intensity },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewPosition;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vViewPosition = -mvPosition.xyz;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 glowColor;
      uniform float intensity;
      varying vec3 vNormal;
      varying vec3 vViewPosition;
      void main() {
        float fresnel = pow(0.68 - dot(normalize(vNormal), normalize(vViewPosition)), 3.0);
        gl_FragColor = vec4(glowColor, clamp(fresnel * intensity, 0.0, 0.88));
      }
    `,
  })
}

function applyThemeAppearance(isDark: boolean) {
  if (!earthMesh || !cloudsMesh || !atmosphereMesh || !ambientLight || !dirLight)
    return

  const earthMat = earthMesh.material as THREE.MeshPhongMaterial
  const cloudMat = cloudsMesh.material as THREE.MeshPhongMaterial
  const atmoMat = atmosphereMesh.material as THREE.ShaderMaterial

  if (isDark) {
    // 真实 4：卫星夜景城市灯光 + 翡翠大气层
    earthMat.map = texNight
    earthMat.emissiveMap = texNight
    earthMat.emissive.setHex(0xFFD28A)
    earthMat.emissiveIntensity = 0.65
    earthMat.bumpScale = 0.022
    earthMat.specularMap = null
    earthMat.specular.setHex(0x224444)
    earthMat.shininess = 10

    cloudMat.opacity = 0.22
    ambientLight.color.setHex(0x99CCFF)
    ambientLight.intensity = 1.65
    dirLight.intensity = 0.8

    atmoMat.uniforms.glowColor!.value.setHex(0x10B981)
    atmoMat.uniforms.intensity!.value = 0.9
  }
  else {
    // 真实 3：高清明亮自然地貌 + 海洋镜面高光 + 3D 云层
    earthMat.map = texDay
    earthMat.emissiveMap = null
    earthMat.emissive.setHex(0x000000)
    earthMat.emissiveIntensity = 0
    earthMat.bumpScale = 0.038
    earthMat.specularMap = texWater
    earthMat.specular.setHex(0x93C5FD)
    earthMat.shininess = 24

    cloudMat.opacity = 0.38
    ambientLight.color.setHex(0xFFFFFF)
    ambientLight.intensity = 1.4
    dirLight.color.setHex(0xFFFDF5)
    dirLight.intensity = 1.65

    atmoMat.uniforms.glowColor!.value.setHex(0x34D399)
    atmoMat.uniforms.intensity!.value = 0.62
  }

  earthMat.needsUpdate = true
  cloudMat.needsUpdate = true
}

function clearDynamicGroup() {
  if (!dynamicGroup)
    return
  while (dynamicGroup.children.length > 0) {
    const child = dynamicGroup.children[0]!
    dynamicGroup.remove(child)
    if (child instanceof THREE.Mesh || child instanceof THREE.Line) {
      child.geometry.dispose()
      if (Array.isArray(child.material))
        child.material.forEach(m => m.dispose())
      else
        child.material.dispose()
    }
  }
  pulseRings = []
  arcPackets = []
}

function rebuildNodesAndArcs() {
  if (!dynamicGroup)
    return
  clearDynamicGroup()

  const clusters = regionClusters.value
  if (clusters.length === 0)
    return

  const upAxis = new THREE.Vector3(0, 0, 1)

  for (let i = 0; i < clusters.length; i++) {
    const cluster = clusters[i]!
    const isOnline = cluster.onlineServers > 0
    const colorHex = isOnline ? 0x10B981 : 0xF59E0B
    const pos = latLonToVec3(cluster.coord, GLOBE_RADIUS)
    const normal = pos.clone().normalize()

    // Glowing core dot
    const pin = new THREE.Mesh(
      new THREE.SphereGeometry(0.026, 16, 16),
      new THREE.MeshBasicMaterial({ color: colorHex }),
    )
    pin.position.copy(pos).multiplyScalar(1.016)
    dynamicGroup.add(pin)

    // Dual staggered pulsing radar rings tangent to globe surface
    for (let r = 0; r < 2; r++) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
      const ringMesh = new THREE.Mesh(new THREE.RingGeometry(0.032, 0.044, 32), ringMat)
      ringMesh.position.copy(normal).multiplyScalar(GLOBE_RADIUS * 1.014)
      ringMesh.quaternion.setFromUnitVectors(upAxis, normal)
      dynamicGroup.add(ringMesh)
      pulseRings.push({
        mesh: ringMesh,
        material: ringMat,
        phase: (i * 0.27 + r * 0.5) % 1,
        speed: 0.65,
      })
    }
  }

  // Build route pairs: connect clusters to userCoord (if distinct) AND connect clusters to each other
  const routePairs: Array<{ from: [number, number], to: [number, number], color: number }> = []
  const user = userCoord.value

  if (user) {
    for (const cluster of clusters) {
      const dist = Math.hypot(cluster.coord[0] - user[0], cluster.coord[1] - user[1])
      if (dist > 3) {
        routePairs.push({
          from: user,
          to: cluster.coord,
          color: cluster.onlineServers > 0 ? 0x10B981 : 0xF59E0B,
        })
      }
    }
  }

  if (clusters.length >= 2) {
    const primary = clusters[0]!
    for (let i = 1; i < clusters.length; i++) {
      const peer = clusters[i]!
      routePairs.push({
        from: primary.coord,
        to: peer.coord,
        color: 0x38BDF8,
      })
    }
  }

  for (let i = 0; i < routePairs.length; i++) {
    const pair = routePairs[i]!
    const start = latLonToVec3(pair.from, GLOBE_RADIUS * 1.012)
    const end = latLonToVec3(pair.to, GLOBE_RADIUS * 1.012)
    const chord = start.distanceTo(end)
    const lift = Math.min(0.42, Math.max(0.14, chord * 0.24))
    const mid = start.clone().add(end).multiplyScalar(0.5).normalize().multiplyScalar(GLOBE_RADIUS * (1 + lift))
    const curve = new THREE.QuadraticBezierCurve3(start, mid, end)

    // Smooth glowing arc tube
    const tubeGeo = new THREE.TubeGeometry(curve, 64, 0.0055, 8, false)
    const tubeMat = new THREE.MeshBasicMaterial({
      color: pair.color,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    })
    dynamicGroup.add(new THREE.Mesh(tubeGeo, tubeMat))

    // 2 staggered racing comet packets per route for vivid motion
    for (let p = 0; p < 2; p++) {
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.02, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0xFFFFFF }),
      )
      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(0.038, 12, 12),
        new THREE.MeshBasicMaterial({
          color: pair.color,
          transparent: true,
          opacity: 0.48,
          depthWrite: false,
        }),
      )
      dynamicGroup.add(head)
      dynamicGroup.add(halo)
      arcPackets.push({
        curve,
        head,
        halo,
        speed: 0.36 + (i % 3) * 0.06,
        offset: (i * 0.23 + p * 0.5) % 1,
      })
    }
  }
}

function syncClusterOverlayPositions() {
  if (!camera || !globeRoot)
    return

  const { width, height } = getRenderSize()
  if (width <= 0 || height <= 0)
    return

  globeRoot.updateMatrixWorld(true)

  for (const cluster of regionClusters.value) {
    const el = clusterOverlayEls.get(cluster.code)
    if (!el)
      continue

    tempWorldPos.copy(latLonToVec3(cluster.coord, GLOBE_RADIUS * 1.03)).applyMatrix4(globeRoot.matrixWorld)
    tempNormal.copy(tempWorldPos).normalize()
    tempToCamera.copy(camera.position).sub(tempWorldPos).normalize()
    const facing = tempNormal.dot(tempToCamera)
    const visible = facing > 0.05

    tempProjected.copy(tempWorldPos).project(camera)
    const xPx = (tempProjected.x * 0.5 + 0.5) * width
    const yPx = (-tempProjected.y * 0.5 + 0.5) * height

    el.style.transform = `translate3d(${xPx}px, ${yPx}px, 0)`
    el.style.opacity = visible ? '1' : '0'
    el.style.filter = visible ? 'blur(0px)' : 'blur(14px)'
  }
}

function setClusterOverlayEl(code: string, el: Element | ComponentPublicInstance | null) {
  if (el instanceof HTMLDivElement) {
    el.style.willChange = 'transform, opacity, filter'
    clusterOverlayEls.set(code, el)
    syncClusterOverlayPositions()
    return
  }
  clusterOverlayEls.delete(code)
}

function bindClusterOverlayRef(code: string): (el: Element | ComponentPublicInstance | null) => void {
  const existingBinder = clusterOverlayRefBinders.get(code)
  if (existingBinder)
    return existingBinder

  const binder = (el: Element | ComponentPublicInstance | null) => setClusterOverlayEl(code, el)
  clusterOverlayRefBinders.set(code, binder)
  return binder
}

function resizeRenderer() {
  if (!renderer || !camera)
    return
  const { width, height } = getRenderSize()
  if (width <= 0 || height <= 0)
    return
  camera.aspect = width / height
  camera.updateProjectionMatrix()
  renderer.setSize(width, height, false)
  syncClusterOverlayPositions()
}

function initThree() {
  if (!canvasRef.value)
    return

  const { width, height } = getRenderSize()
  scene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(38, width / Math.max(height, 1), 0.1, 100)
  camera.position.set(0, 0.55, 3.08)
  camera.lookAt(0, 0, 0)

  renderer = new THREE.WebGLRenderer({
    canvas: canvasRef.value,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.setSize(width, height, false)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.12

  ambientLight = new THREE.AmbientLight(0xFFFFFF, 1.4)
  scene.add(ambientLight)

  dirLight = new THREE.DirectionalLight(0xFFFDF5, 1.65)
  dirLight.position.set(3.8, 2.8, 4.2)
  scene.add(dirLight)

  globeRoot = new THREE.Group()
  globeRoot.rotation.y = yaw
  globeRoot.rotation.x = pitch
  scene.add(globeRoot)

  const texLoader = new THREE.TextureLoader()
  const loadColorTex = (url: string) => {
    const tex = texLoader.load(url)
    tex.colorSpace = THREE.SRGBColorSpace
    return tex
  }
  texDay = loadColorTex(earthDayUrl)
  texNight = loadColorTex(earthNightUrl)
  texBump = texLoader.load(earthTopologyUrl)
  texWater = texLoader.load(earthWaterUrl)
  texClouds = texLoader.load(earthCloudsUrl)

  const sphereGeo = new THREE.SphereGeometry(GLOBE_RADIUS, 64, 64)
  earthMesh = new THREE.Mesh(
    sphereGeo,
    new THREE.MeshPhongMaterial({
      map: texDay,
      bumpMap: texBump,
      bumpScale: 0.038,
      specularMap: texWater,
      specular: new THREE.Color(0x93C5FD),
      shininess: 24,
    }),
  )
  globeRoot.add(earthMesh)

  const cloudGeo = new THREE.SphereGeometry(GLOBE_RADIUS * 1.016, 64, 64)
  cloudsMesh = new THREE.Mesh(
    cloudGeo,
    new THREE.MeshPhongMaterial({
      map: texClouds,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    }),
  )
  cloudsMesh.rotation.z = 0.08
  globeRoot.add(cloudsMesh)

  atmosphereMesh = new THREE.Mesh(
    new THREE.SphereGeometry(GLOBE_RADIUS * 1.115, 64, 64),
    createAtmosphereMaterial(0x34D399, 0.62),
  )
  scene.add(atmosphereMesh)

  // Subtle tilted satellite orbit ring + gliding light dot
  orbitGroup = new THREE.Group()
  orbitGroup.rotation.z = -0.32
  orbitGroup.rotation.x = 0.42
  const orbitRing = new THREE.Mesh(
    new THREE.TorusGeometry(GLOBE_RADIUS * 1.24, 0.0032, 12, 128),
    new THREE.MeshBasicMaterial({
      color: 0x10B981,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    }),
  )
  orbitRing.rotation.x = Math.PI / 2
  orbitGroup.add(orbitRing)

  satelliteMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.022, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0x34D399 }),
  )
  orbitGroup.add(satelliteMesh)
  scene.add(orbitGroup)

  dynamicGroup = new THREE.Group()
  globeRoot.add(dynamicGroup)

  applyThemeAppearance(appStore.isDark)
  rebuildNodesAndArcs()
  syncClusterOverlayPositions()
}

function renderFrame(now: number) {
  if (!renderer || !scene || !camera || !globeRoot)
    return

  const dt = lastFrameTime > 0 ? Math.min((now - lastFrameTime) / 1000, 0.1) : 0.016
  lastFrameTime = now
  elapsedTime += dt

  if (!isPointerDown && shouldAutoRotate.value)
    targetYaw += dt * 0.16

  yaw += (targetYaw - yaw) * Math.min(1, dt * 8)
  pitch += (targetPitch - pitch) * Math.min(1, dt * 8)
  globeRoot.rotation.y = yaw
  globeRoot.rotation.x = pitch

  if (cloudsMesh && shouldAutoRotate.value)
    cloudsMesh.rotation.y += dt * 0.055

  if (satelliteMesh) {
    const orbitAngle = elapsedTime * 0.72
    const orbitR = GLOBE_RADIUS * 1.24
    satelliteMesh.position.set(Math.cos(orbitAngle) * orbitR, 0, Math.sin(orbitAngle) * orbitR)
  }

  for (const ring of pulseRings) {
    const t = (elapsedTime * ring.speed + ring.phase) % 1
    const scale = 0.8 + t * 2.9
    ring.mesh.scale.set(scale, scale, 1)
    ring.material.opacity = (1 - t) * (1 - t) * 0.9
  }

  for (const packet of arcPackets) {
    const t = (elapsedTime * packet.speed + packet.offset) % 1
    const pos = packet.curve.getPoint(t)
    packet.head.position.copy(pos)
    packet.halo.position.copy(pos)
    const pulse = 0.85 + Math.sin(elapsedTime * 10 + packet.offset * 6) * 0.25
    packet.halo.scale.setScalar(pulse)
  }

  renderer.render(scene, camera)
  syncClusterOverlayPositions()
}

const { pause: pauseRaf, resume: resumeRaf } = useRafFn(
  ({ timestamp }) => {
    renderFrame(timestamp)
  },
  { immediate: false },
)

function syncRafState() {
  if (!renderer) {
    pauseRaf()
    return
  }
  if (shouldRender.value) {
    lastFrameTime = 0
    resumeRaf()
  }
  else {
    pauseRaf()
  }
}

onMounted(() => {
  initThree()
  syncRafState()
})

onBeforeUnmount(() => {
  pauseRaf()
  clearDynamicGroup()
  if (scene) {
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
        obj.geometry.dispose()
        if (Array.isArray(obj.material))
          obj.material.forEach(m => m.dispose())
        else
          obj.material.dispose()
      }
    })
  }
  texDay?.dispose()
  texNight?.dispose()
  texBump?.dispose()
  texWater?.dispose()
  texClouds?.dispose()
  renderer?.dispose()
  renderer = null
  scene = null
  camera = null
  globeRoot = null
  dynamicGroup = null
  earthMesh = null
  cloudsMesh = null
  atmosphereMesh = null
  orbitGroup = null
  satelliteMesh = null
  clusterOverlayEls.clear()
})

watch([containerWidth, containerHeight], () => {
  resizeRenderer()
})

watch(() => appStore.isDark, (isDark) => {
  applyThemeAppearance(isDark)
})

watch(() => appStore.earthViewMode, (mode) => {
  if (mode === 'earth-stop') {
    yaw = DEFAULT_YAW
    targetYaw = DEFAULT_YAW
    pitch = DEFAULT_PITCH
    targetPitch = DEFAULT_PITCH
  }
  syncRafState()
})

watch(
  [() => regionClusters.value.map(clusterKey).join(','), userCoord],
  async () => {
    rebuildNodesAndArcs()
    await nextTick()
    syncClusterOverlayPositions()
  },
)

watch(shouldRender, () => {
  syncRafState()
})

function onPointerDown(e: PointerEvent) {
  isPointerDown = true
  lastPointerX = e.clientX
  lastPointerY = e.clientY
  const target = e.currentTarget as HTMLElement
  target.setPointerCapture(e.pointerId)
}

function onPointerMove(e: PointerEvent) {
  if (!isPointerDown)
    return
  const deltaX = e.clientX - lastPointerX
  const deltaY = e.clientY - lastPointerY
  lastPointerX = e.clientX
  lastPointerY = e.clientY
  targetYaw += deltaX / 180
  targetPitch = clampPitch(targetPitch + deltaY / 240)
}

function onPointerUp(e: PointerEvent) {
  isPointerDown = false
  const target = e.currentTarget as HTMLElement
  if (target.hasPointerCapture(e.pointerId))
    target.releasePointerCapture(e.pointerId)
}

const totalServers = computed(() => displayNodes.value.length)
const onlineServers = computed(() => displayNodes.value.filter(node => node.online).length)
const offlineServers = computed(() => totalServers.value - onlineServers.value)

function rateFor(code: string): RegionRate {
  return regionRates.value.get(code) ?? { up: 0, down: 0 }
}

function formatRate(bytesPerSec: number): string {
  const { value, unit } = formatBytesPerSecondSplit(bytesPerSec, appStore.byteDecimals)
  return `${value} ${unit}`
}
</script>

<template>
  <div ref="containerRef" class="relative aspect-square w-full max-w-md mx-auto -translate-y-6 md:-translate-y-12">
    <canvas
      ref="canvasRef"
      class="earth-globe-canvas absolute inset-0 w-full h-full select-none touch-none cursor-grab active:cursor-grabbing"
      @pointerdown="onPointerDown" @pointermove="onPointerMove" @pointerup="onPointerUp" @pointercancel="onPointerUp"
    />

    <template v-for="cluster in regionClusters" :key="cluster.code">
      <div
        :ref="bindClusterOverlayRef(cluster.code)"
        class="absolute -top-7.5 left-0 pointer-events-none rounded backdrop-blur transition-[opacity,filter] duration-500"
      >
        <img
          :src="getApiAssetUrl(`flags/${cluster.code.toLowerCase()}.svg`)" :alt="cluster.code"
          class="size-4 block absolute -bottom-2 -left-2 z-1 drop-shadow-[0_0_2px_rgba(0,0,0,0.1)]"
        >
        <div class="relative z-2 bg-background/60 rounded py-0.5 px-1 text-xs zoom-80 items-start justify-center text-nowrap">
          <div class="text-green-600 flex flex-row items-center gap-0.5">
            <Icon icon="tabler:chevron-up" width="12" height="12" /> {{ formatRate(rateFor(cluster.code).up) }}
          </div>
          <div class="text-blue-600 flex flex-row items-center gap-0.5">
            <Icon icon="tabler:chevron-down" width="12" height="12" /> {{ formatRate(rateFor(cluster.code).down) }}
          </div>
        </div>
      </div>
    </template>

    <div
      v-if="totalServers > 0"
      class="absolute top-6 md:top-12 left-0 text-[10px] text-muted-foreground pointer-events-none flex gap-2 items-center backdrop-blur-lg bg-background/60 rounded px-2 py-0.5"
    >
      <div v-if="onlineServers > 0" class="flex items-center gap-1">
        <span class="inline-block size-1.5 rounded-full bg-green-600 animate-pulse" />
        <span class="text-green-600">{{ onlineServers }}</span>
      </div>
      <div v-if="offlineServers > 0" class="flex items-center gap-1">
        <span class="inline-block size-1.5 rounded-full bg-yellow-600 animate-pulse" />
        <span class="text-yellow-600">{{ offlineServers }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.earth-globe-canvas {
  contain: layout paint;
}
</style>
