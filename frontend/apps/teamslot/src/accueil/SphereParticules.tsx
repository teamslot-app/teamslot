import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Group,
  Mesh,
  Points,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
} from 'three'
import { jeton } from './jetons'

/**
 * Le parcours de la sphère : pour chaque fraction du défilement de la page (p), sa place à l'écran
 * (x, y en fractions de la fenêtre, 0,0 = en haut à gauche) et son diamètre (fraction de la hauteur).
 * Grande à droite du titre, puis dans la marge droite pendant le contenu (jamais sur un titre ni une carte),
 * et de retour en grand près de l'appel final.
 */
type Etape = { p: number; x: number; y: number; taille: number }
const ETAPES: Etape[] = [
  { p: 0, x: 0.72, y: 0.57, taille: 0.44 },
  { p: 0.08, x: 0.925, y: 0.78, taille: 0.14 },
  { p: 0.5, x: 0.93, y: 0.83, taille: 0.13 },
  { p: 0.9, x: 0.925, y: 0.8, taille: 0.14 },
  { p: 1, x: 0.75, y: 0.58, taille: 0.42 },
]
/** Sur téléphone, le texte prend toute la largeur : la sphère se glisse dans les coins libres. */
const ETAPES_TELEPHONE: Etape[] = [
  { p: 0, x: 0.83, y: 0.69, taille: 0.15 },
  { p: 0.08, x: 0.87, y: 0.9, taille: 0.09 },
  { p: 0.5, x: 0.88, y: 0.91, taille: 0.08 },
  { p: 0.9, x: 0.87, y: 0.9, taille: 0.09 },
  { p: 1, x: 0.78, y: 0.82, taille: 0.16 },
]
/** Pendant « Une phrase suffit », la sphère vient à côté de la phrase pour « avaler » les étiquettes. */
const FOYER_PHRASE = { x: 0.74, y: 0.52, taille: 0.46 }
const FOYER_PHRASE_TELEPHONE = { x: 0.78, y: 0.2, taille: 0.2 }

const borne = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v))
const lisse = (a: number, b: number, v: number) => {
  const t = borne((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}

function position(etapes: Etape[], p: number) {
  const i = Math.max(0, etapes.findIndex((e) => e.p >= p) - 1)
  const a = etapes[i]
  const b = etapes[Math.min(i + 1, etapes.length - 1)]
  const t = b.p === a.p ? 0 : lisse(0, 1, (p - a.p) / (b.p - a.p))
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    taille: a.taille + (b.taille - a.taille) * t,
  }
}

/** Points répartis régulièrement sur la sphère (spirale de Fibonacci), avec de quoi les faire vivre. */
function creerPoints(nombre: number) {
  const positions = new Float32Array(nombre * 3)
  const directions = new Float32Array(nombre * 3)
  const hasard = new Float32Array(nombre * 4) // phase, vitesse du scintillement, taille, poids de l'aspiration
  const or = Math.PI * (3 - Math.sqrt(5))
  for (let i = 0; i < nombre; i++) {
    const y = 1 - (i / (nombre - 1)) * 2
    const r = Math.sqrt(1 - y * y)
    const a = or * i
    positions.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3)
    // direction de l'éclatement : vers l'extérieur, déviée au hasard
    const dx = Math.cos(a) * r + (Math.random() - 0.5) * 0.9
    const dy = y + (Math.random() - 0.5) * 0.9
    const dz = Math.sin(a) * r + (Math.random() - 0.5) * 0.9
    const n = Math.hypot(dx, dy, dz) || 1
    const loin = 0.6 + Math.random() * 1.6
    directions.set([(dx / n) * loin, (dy / n) * loin, (dz / n) * loin], i * 3)
    hasard.set(
      [Math.random() * 6.28, 0.6 + Math.random() * 2.2, 0.55 + Math.random() * 0.9, 0.55 + Math.random() * 0.45],
      i * 4,
    )
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(positions, 3))
  g.setAttribute('aDirection', new BufferAttribute(directions, 3))
  g.setAttribute('aHasard', new BufferAttribute(hasard, 4))
  return g
}

const VERTEX_POINTS = /* glsl */ `
  uniform float uTemps;
  uniform float uAspiration;
  uniform float uDispersion;
  uniform float uPixel;
  attribute vec3 aDirection;
  attribute vec4 aHasard;
  varying float vAvant;
  varying float vEclat;
  void main() {
    vec3 p = position * (1.0 - 0.82 * uAspiration * aHasard.w);
    // en éclatant, les points tournent un peu autour de l'axe vertical
    float tourne = uDispersion * (1.2 + aHasard.w);
    vec3 dir = vec3(aDirection.x * cos(tourne) - aDirection.z * sin(tourne), aDirection.y, aDirection.x * sin(tourne) + aDirection.z * cos(tourne));
    p += dir * uDispersion;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vAvant = normalize(mat3(modelViewMatrix) * position).z * 0.5 + 0.5;
    vEclat = 0.55 + 0.45 * sin(uTemps * aHasard.y + aHasard.x);
    float echelle = length(modelViewMatrix[0].xyz);
    gl_PointSize = max(1.2, aHasard.z * uPixel * echelle * (12.0 / -mv.z) * (0.65 + 0.55 * vAvant) * (0.8 + 0.4 * vEclat));
    gl_Position = projectionMatrix * mv;
  }
`
const FRAGMENT_POINTS = /* glsl */ `
  uniform vec3 uCitron;
  uniform vec3 uPapier;
  uniform float uOpacite;
  uniform float uAspiration;
  varying float vAvant;
  varying float vEclat;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float halo = smoothstep(0.5, 0.0, d);
    float coeur = smoothstep(0.22, 0.0, d);
    vec3 couleur = mix(uCitron, uPapier, coeur * (0.35 + 0.5 * vEclat * vAvant));
    float alpha = (halo * 0.55 + coeur) * mix(0.14, 1.0, vAvant) * (0.55 + 0.45 * vEclat) * (1.0 + uAspiration * 0.8);
    gl_FragColor = vec4(couleur, alpha * uOpacite);
  }
`
/** Coque de verre : seul le bord s'illumine (effet de Fresnel). */
const VERTEX_COQUE = /* glsl */ `
  varying vec3 vNormale;
  varying vec3 vVue;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormale = normalize(normalMatrix * normal);
    vVue = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`
const FRAGMENT_COQUE = /* glsl */ `
  uniform vec3 uCitron;
  uniform float uOpacite;
  varying vec3 vNormale;
  varying vec3 vVue;
  void main() {
    float bord = pow(1.0 - abs(dot(vNormale, vVue)), 6.0);
    gl_FragColor = vec4(uCitron, bord * 0.32 * uOpacite);
  }
`
/** Lueur du cœur, sur un carré toujours face à la caméra. */
const VERTEX_LUEUR = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`
const FRAGMENT_LUEUR = /* glsl */ `
  uniform vec3 uCitron;
  uniform float uIntensite;
  varying vec2 vUv;
  void main() {
    float d = length(vUv - 0.5) * 2.0;
    float l = exp(-d * d * 5.0) * uIntensite + exp(-d * d * 40.0) * uIntensite * 0.6;
    gl_FragColor = vec4(uCitron, l);
  }
`

/** Tout ce qui est créé une seule fois pour la scène (géométries, matières, anneaux). */
function creerScene(telephone: boolean) {
  const citron = jeton('citron')
  const papier = jeton('papier')
  const commun = {
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  }
  const points = new ShaderMaterial({
    ...commun,
    vertexShader: VERTEX_POINTS,
    fragmentShader: FRAGMENT_POINTS,
    uniforms: {
      uTemps: { value: 0 },
      uAspiration: { value: 0 },
      uDispersion: { value: 0 },
      uPixel: { value: 3 * Math.min(window.devicePixelRatio || 1, 1.5) },
      uOpacite: { value: 0 },
      uCitron: { value: citron },
      uPapier: { value: papier },
    },
  })
  const coque = new ShaderMaterial({
    ...commun,
    vertexShader: VERTEX_COQUE,
    fragmentShader: FRAGMENT_COQUE,
    uniforms: { uCitron: { value: citron }, uOpacite: { value: 0 } },
  })
  const lueur = new ShaderMaterial({
    ...commun,
    vertexShader: VERTEX_LUEUR,
    fragmentShader: FRAGMENT_LUEUR,
    uniforms: { uCitron: { value: citron }, uIntensite: { value: 0 } },
  })
  const anneau = new MeshBasicMaterial({
    ...commun,
    color: citron,
    opacity: 0,
  })
  const formeAnneau = new TorusGeometry(1.12, 0.006, 6, 180)
  // trois orbites : deux presque verticales (ellipses comme sur la maquette), une penchée
  const anneaux = [
    { x: 0, z: 0.12, vitesse: 0.35 },
    { x: 0, z: -0.5, vitesse: -0.22 },
    { x: 1.25, z: 0.3, vitesse: 0.15 },
  ].map((a) => {
    const m = new Mesh(formeAnneau, anneau)
    m.rotation.set(a.x, 0, a.z)
    m.userData.vitesse = a.vitesse
    return m
  })
  return {
    geometriePoints: creerPoints(telephone ? 650 : 1500),
    points,
    coque,
    formeCoque: new SphereGeometry(1.18, 48, 24),
    lueur,
    formeLueur: new PlaneGeometry(3.2, 3.2),
    anneau,
    anneaux,
  }
}

/** Progression (0 → 1) d'une section épinglée (position: sticky) et à quel point elle occupe l'écran. */
function suiviSection(el: HTMLElement | null) {
  if (!el) return { progression: 0, presence: 0 }
  const r = el.getBoundingClientRect()
  const h = window.innerHeight
  const progression = borne(-r.top / Math.max(r.height - h, 1))
  const presence = borne(Math.min((h - r.top) / (h * 0.6), r.bottom / (h * 0.6)))
  return { progression, presence }
}

function Sphere({ surPremiereImage }: { surPremiereImage: () => void }) {
  const exterieur = useRef<Group>(null)
  const interieur = useRef<Group>(null)
  const souris = useRef({ x: 0, y: 0 })
  const sections = useRef<{
    phrase: HTMLElement | null
    final: HTMLElement | null
  }>({ phrase: null, final: null })
  const dejaVue = useRef(false)
  // les objets three.js sont modifiés à chaque image par leurs ref (jamais l'état React lui-même)
  const nuage = useRef<Points>(null)
  const coque = useRef<Mesh>(null)
  const lueur = useRef<Mesh>(null)
  const orbites = useRef<Group>(null)
  const { viewport } = useThree()
  const telephone = viewport.aspect < 1
  const [scene] = useState(() => creerScene(telephone))

  useEffect(() => {
    sections.current = {
      phrase: document.getElementById('phrase'),
      final: document.getElementById('final'),
    }
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    function bouger(e: PointerEvent) {
      souris.current = {
        x: e.clientX / window.innerWidth - 0.5,
        y: e.clientY / window.innerHeight - 0.5,
      }
    }
    window.addEventListener('pointermove', bouger)
    return () => window.removeEventListener('pointermove', bouger)
  }, [])

  useEffect(
    () => () => {
      scene.geometriePoints.dispose()
      scene.formeCoque.dispose()
      scene.formeLueur.dispose()
      scene.anneaux[0].geometry.dispose()
      for (const m of [scene.points, scene.coque, scene.lueur, scene.anneau]) m.dispose()
    },
    [scene],
  )

  useFrame((etat, dt) => {
    const ext = exterieur.current
    const int = interieur.current
    const pts = nuage.current
    const verre = coque.current
    const halo = lueur.current
    const anneaux = orbites.current
    if (!ext || !int || !pts || !verre || !halo || !anneaux) return
    if (!dejaVue.current) {
      dejaVue.current = true
      surPremiereImage()
    }
    const temps = etat.clock.elapsedTime
    const max = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1)
    const base = position(telephone ? ETAPES_TELEPHONE : ETAPES, borne(window.scrollY / max))

    // « Une phrase suffit » : la sphère vient à côté de la phrase, puis aspire les étiquettes
    const phrase = suiviSection(sections.current.phrase)
    const foyer = lisse(0, 1, phrase.presence)
    const aspiration = foyer * lisse(0.45, 0.78, phrase.progression) * (1 - lisse(0.86, 1, phrase.progression))
    // appel final : elle éclate en entrant, puis se reforme quand la section est en place
    const final = sections.current.final
    const entree = final ? borne(1 - final.getBoundingClientRect().top / window.innerHeight) : 0
    const dispersion = Math.sin(Math.PI * lisse(0.05, 0.95, entree)) * 1.1

    const f = telephone ? FOYER_PHRASE_TELEPHONE : FOYER_PHRASE
    const x = base.x + (f.x - base.x) * foyer
    const y = base.y + (f.y - base.y) * foyer
    const taille = base.taille + (f.taille - base.taille) * foyer

    const amorti = 1 - Math.exp(-dt * 5)
    ext.position.x += ((x - 0.5) * viewport.width - ext.position.x) * amorti
    ext.position.y += ((0.5 - y) * viewport.height - ext.position.y) * amorti
    const echelle = (taille * viewport.height) / 2.4
    ext.scale.setScalar(ext.scale.x + (echelle - ext.scale.x) * amorti)

    // rotation lente, plus rapide pendant l'aspiration ; la souris la penche légèrement
    int.rotation.y += dt * (0.12 + aspiration * 1.4)
    int.rotation.x += (souris.current.y * 0.35 + 0.18 - int.rotation.x) * amorti
    int.rotation.z += (-souris.current.x * 0.25 - int.rotation.z) * amorti
    for (const a of anneaux.children) a.rotation.y += dt * (a.userData.vitesse as number) * (1 + aspiration * 3)

    const apparition = lisse(0, 1.2, temps)
    const u = (pts.material as ShaderMaterial).uniforms
    u.uTemps.value = temps
    u.uAspiration.value = aspiration
    u.uDispersion.value = dispersion
    u.uOpacite.value = apparition
    ;(verre.material as ShaderMaterial).uniforms.uOpacite.value = apparition * (1 - lisse(0.1, 0.6, dispersion))
    ;((anneaux.children[0] as Mesh).material as MeshBasicMaterial).opacity =
      apparition * 0.42 * (1 - lisse(0.1, 0.7, dispersion))
    ;(halo.material as ShaderMaterial).uniforms.uIntensite.value =
      apparition * (0.07 + aspiration * 0.75 + Math.sin(temps * 1.3) * 0.02)
  })

  return (
    <group ref={exterieur} position={[viewport.width * 0.22, 0, 0]} scale={0.001}>
      <mesh ref={lueur} geometry={scene.formeLueur} material={scene.lueur} />
      <group ref={interieur}>
        <points ref={nuage} geometry={scene.geometriePoints} material={scene.points} />
        <mesh ref={coque} geometry={scene.formeCoque} material={scene.coque} />
        <group ref={orbites}>
          {scene.anneaux.map((a, i) => (
            <primitive key={i} object={a} />
          ))}
        </group>
      </group>
    </group>
  )
}

/**
 * La sphère de particules de l'accueil (écrite pour TeamSlot) : des points lumineux citron sur une sphère,
 * trois anneaux en orbite et une coque de verre. Elle suit le défilement de la page, aspire les étiquettes de
 * « Une phrase suffit » et éclate puis se reforme à l'appel final. Posée au-dessus des fonds des sections et
 * sous leur texte. Aucun fichier à télécharger : tout est calculé (three.js, chargé seulement sur l'accueil).
 */
export default function SphereParticules({ surEtape }: { surEtape: (etape: number) => void }) {
  useEffect(() => surEtape(1), [surEtape])
  return (
    <div aria-hidden="true" className="sphere-3d pointer-events-none fixed inset-0 z-10">
      <Canvas
        dpr={[1, 1.5]}
        camera={{ position: [0, 0, 12], fov: 30 }}
        gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
        onCreated={() => surEtape(2)}
      >
        <Sphere surPremiereImage={() => surEtape(3)} />
      </Canvas>
    </div>
  )
}
