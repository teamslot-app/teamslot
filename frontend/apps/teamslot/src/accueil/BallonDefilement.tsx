import { Canvas, useFrame, useThree, type RootState } from '@react-three/fiber'
import { Suspense, useMemo, useRef } from 'react'
import { Group, PMREMGenerator } from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import BallonReel from './BallonReel'
import { jeton } from './jetons'

const RAYON = 1

/**
 * Le parcours du ballon : pour chaque fraction du défilement de la page (p), sa place à l'écran
 * (x, y en fractions de la fenêtre, 0,0 = en haut à gauche) et son diamètre (fraction de la hauteur).
 * Il part à droite du titre, roule sous les étapes, puis revient près de l'appel final (maquette Figma).
 */
// Le ballon reste dans la marge droite pendant les sections de contenu : il ne passe jamais sur un titre ni une carte.
const ETAPES = [
  { p: 0, x: 0.73, y: 0.6, taille: 0.34 },
  { p: 0.12, x: 0.92, y: 0.78, taille: 0.13 },
  { p: 0.5, x: 0.93, y: 0.84, taille: 0.11 },
  { p: 0.86, x: 0.92, y: 0.8, taille: 0.13 },
  { p: 1, x: 0.76, y: 0.66, taille: 0.26 },
]

function lisse(t: number) {
  return t * t * (3 - 2 * t)
}

/** Interpolation douce entre les deux étapes qui encadrent p. */
function position(p: number) {
  const i = Math.max(0, ETAPES.findIndex((e) => e.p >= p) - 1)
  const a = ETAPES[i]
  const b = ETAPES[Math.min(i + 1, ETAPES.length - 1)]
  const t = b.p === a.p ? 0 : lisse((p - a.p) / (b.p - a.p))
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, taille: a.taille + (b.taille - a.taille) * t }
}

/** Reflets doux du ballon, calculés sur place à la création du canevas (aucune image à télécharger). */
function reflets({ gl, scene }: RootState) {
  const pmrem = new PMREMGenerator(gl)
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environmentIntensity = 0.45 // reflets discrets : le cuir garde sa couleur, de nuit
  pmrem.dispose()
}

function Ballon() {
  const groupe = useRef<Group>(null)
  const { viewport } = useThree()
  const telephone = viewport.aspect < 1

  useFrame((_, dt) => {
    const g = groupe.current
    if (!g) return
    const max = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1)
    const cible = position(Math.min(1, Math.max(0, window.scrollY / max)))
    // sur téléphone : plus petit, il part à droite du titre (place libre) puis suit le même parcours
    const x = telephone ? Math.min(0.85, Math.max(0.15, 0.5 + (cible.x - 0.5) * 1.5)) : cible.x
    const y = telephone ? 0.33 + (cible.y - 0.6) * 1.2 : cible.y
    const taille = cible.taille * (telephone ? 0.35 : 1)
    const echelle = (taille * viewport.height) / (2 * RAYON)
    const amorti = 1 - Math.exp(-dt * 6)
    const avantX = g.position.x
    g.position.x += ((x - 0.5) * viewport.width - g.position.x) * amorti
    g.position.y += ((0.5 - y) * viewport.height - g.position.y) * amorti
    g.scale.setScalar(g.scale.x + (echelle - g.scale.x) * amorti)
    // il roule : la rotation suit le chemin parcouru, plus une lente rotation sur lui-même
    g.rotation.z -= (g.position.x - avantX) / Math.max(g.scale.x * RAYON, 0.01)
    g.rotation.y += dt * 0.35
  })

  return (
    <group ref={groupe} position={[viewport.width * 0.23, -viewport.height * 0.1, 0]} scale={0.001}>
      <BallonReel rayon={RAYON} />
    </group>
  )
}

/**
 * Le seul élément 3D de l'accueil : le vrai ballon (Poly Haven, CC0), posé au-dessus des fonds des sections et
 * sous leur texte. Il suit le défilement de la page. Chargé à part (lazy) avec three.js, seulement sur l'accueil.
 */
export default function BallonDefilement() {
  const projecteur = useMemo(() => jeton('projecteur'), [])
  const ciel = useMemo(() => jeton('ciel'), [])
  return (
    <div aria-hidden="true" className="ballon-3d pointer-events-none fixed inset-0 z-10">
      <Canvas
        dpr={[1, 1.5]}
        camera={{ position: [0, 0, 12], fov: 30 }}
        gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
        onCreated={reflets}
      >
        <ambientLight intensity={0.25} color={ciel} />
        <directionalLight position={[-6, 8, 6]} intensity={1.5} color={projecteur} />
        <directionalLight position={[6, -2, -4]} intensity={0.6} color={ciel} />
        <Suspense fallback={null}>
          <Ballon />
        </Suspense>
      </Canvas>
    </div>
  )
}
