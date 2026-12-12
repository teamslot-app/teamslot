import { useEffect, useRef } from 'react'

/*
 * Copie de apps/teamslot/src/ui/FondVivant.tsx (refonte du gérant, même thème). Garder les deux identiques.
 * Fond animé des pages connectées : dégradé « pelouse de nuit » qui ondule lentement, avec un léger grain.
 * Adapté du composant Velaris (shader WebGL) au projet :
 *   - couleurs lues dans les jetons du thème (index.css), jamais écrites en dur (garde-fou) ;
 *   - aucun style en ligne : la taille vient des classes (la CSP de production bloque style=) ;
 *   - intensité plafonnée (u_force) pour garder le contraste du texte (sauge sur le fond ≥ 4,5:1, WCAG AA) ;
 *   - « réduire les animations » : une seule image fixe, pas de boucle, pas de projecteur ;
 *   - projecteur : une lumière douce suit le curseur (ou le doigt), comme un projecteur de stade sur la pelouse ;
 *     elle suit avec un léger retard (lissage) et s'éteint quand le curseur quitte la fenêtre ;
 *   - sans WebGL (vieux navigateur, tests) : rien n'est dessiné, le fond uni de la page reste.
 * Bruit simplex 2D : Ian McEwan et Stefan Gustavson (Ashima Arts), licence MIT.
 */

const SOMMETS = `
attribute vec2 position;
varying vec2 vUv;
void main() {
  vUv = position * 0.5 + 0.5;
  gl_Position = vec4(position, 0.0, 1.0);
}
`

const FRAGMENTS = `
precision highp float;
varying vec2 vUv;
uniform vec2 u_resolution;
uniform float u_time;
uniform float u_grain;
uniform float u_force;
uniform vec2 u_souris;     // position du curseur, de 0 à 1 (origine en bas à gauche)
uniform float u_presence;  // 0 : pas de curseur ; 1 : projecteur allumé
uniform vec3 u_colors[4];
uniform vec3 u_bg;

vec3 permute(vec3 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }

float snoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
  vec2 i = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod(i, 289.0);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m;
  m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x = a0.x * x0.x + h.x * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

void main() {
  vec2 uv = vUv;
  vec2 p = uv - 0.5;
  p.x *= u_resolution.x / u_resolution.y;
  float t = u_time * 0.1;

  float n1 = snoise(p * 0.4 + vec2(t * 0.2, -t * 0.3));
  float n2 = snoise(p * 0.55 + vec2(-t * 0.15, t * 0.25) + n1 * 0.25);
  float n3 = snoise(p * 0.75 + vec2(t * 0.1, -t * 0.2) + n2 * 0.2);

  float dist = length(p) * 1.5;
  float vignette = 1.0 - smoothstep(0.3, 1.2, dist);

  vec3 col = u_bg;
  col = mix(col, u_colors[0], smoothstep(-0.2, 0.5, n1) * 0.85);
  col = mix(col, u_colors[1], smoothstep(-0.1, 0.6, n2) * 0.7);
  col = mix(col, u_colors[2], smoothstep(-0.3, 0.4, n3) * 0.6);
  col = mix(col, u_colors[3], smoothstep(0.0, 0.7, n1 * n2) * 0.5);
  col += u_colors[1] * smoothstep(0.8, 0.0, dist) * 0.3;
  col = mix(col * 0.2, col, vignette);

  // projecteur : halo autour du curseur, teinté du vert de la tonte (jamais du blanc : le texte reste lisible)
  vec2 s = u_souris - 0.5;
  s.x *= u_resolution.x / u_resolution.y;
  float halo = smoothstep(0.45, 0.0, length(p - s)) * u_presence;
  col = mix(col, u_colors[1] * 1.3, halo * 0.4);

  // plafond d'intensité : on ne s'éloigne du fond (nuit) que de u_force, pour garder le texte lisible
  col = mix(u_bg, col, u_force);

  float grain = fract(sin(dot(uv, vec2(12.9898, 78.233))) * 43758.5453 + u_time);
  col += (grain - 0.5) * u_grain * 0.1;
  gl_FragColor = vec4(col, 1.0);
}
`

/** Couleur d'un jeton du thème (« --color-gazon ») en RVB de 0 à 1. */
function jeton(nom: string): [number, number, number] {
  const valeur = getComputedStyle(document.documentElement).getPropertyValue(`--color-${nom}`).trim().replace('#', '')
  return [0, 2, 4].map((i) => parseInt(valeur.slice(i, i + 2), 16) / 255) as [number, number, number]
}

const VITESSE = 1.2
const GRAIN = 0.25
const FORCE = 0.7
/** Part du chemin parcourue à chaque image vers le curseur : petit = projecteur qui suit avec retard. */
const LISSAGE = 0.08

export default function FondVivant() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || typeof WebGLRenderingContext === 'undefined') return
    let ctx: WebGLRenderingContext | null
    try {
      ctx = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' })
    } catch {
      return
    }
    if (!ctx) return

    const shader = (type: number, source: string) => {
      const s = ctx.createShader(type)
      if (!s) return null
      ctx.shaderSource(s, source)
      ctx.compileShader(s)
      return ctx.getShaderParameter(s, ctx.COMPILE_STATUS) ? s : null
    }
    const vs = shader(ctx.VERTEX_SHADER, SOMMETS)
    const fs = shader(ctx.FRAGMENT_SHADER, FRAGMENTS)
    const programme = ctx.createProgram()
    if (!vs || !fs || !programme) return
    ctx.attachShader(programme, vs)
    ctx.attachShader(programme, fs)
    ctx.linkProgram(programme)
    if (!ctx.getProgramParameter(programme, ctx.LINK_STATUS)) return
    ctx.useProgram(programme)

    const tampon = ctx.createBuffer()
    ctx.bindBuffer(ctx.ARRAY_BUFFER, tampon)
    ctx.bufferData(ctx.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), ctx.STATIC_DRAW)
    const position = ctx.getAttribLocation(programme, 'position')
    ctx.enableVertexAttribArray(position)
    ctx.vertexAttribPointer(position, 2, ctx.FLOAT, false, 0, 0)

    const u = (nom: string) => ctx.getUniformLocation(programme, nom)
    const uResolution = u('u_resolution')
    const uTemps = u('u_time')
    // valeurs fixes : envoyées une seule fois
    ctx.uniform1f(u('u_grain'), GRAIN)
    ctx.uniform1f(u('u_force'), FORCE)
    ctx.uniform3f(u('u_bg'), ...jeton('nuit'))
    ctx.uniform3fv(u('u_colors'), new Float32Array(['gazon', 'gazon-tonte', 'nuit-claire', 'ciel'].flatMap(jeton)))

    // Un fond flou n'a pas besoin de la pleine résolution : 1 pixel du canvas par pixel CSS au plus.
    const redimensionner = () => {
      canvas.width = canvas.clientWidth
      canvas.height = canvas.clientHeight
      ctx.viewport(0, 0, canvas.width, canvas.height)
      ctx.uniform2f(uResolution, canvas.width, canvas.height)
    }
    // Projecteur : cible = curseur ; la lumière la rejoint peu à peu (lissage), et s'éteint hors de la fenêtre.
    const uSouris = u('u_souris')
    const uPresence = u('u_presence')
    const cible = { x: 0.5, y: 0.5, presence: 0 }
    const actuel = { x: 0.5, y: 0.5, presence: 0 }
    const surMouvement = (e: PointerEvent) => {
      cible.x = e.clientX / window.innerWidth
      cible.y = 1 - e.clientY / window.innerHeight
      cible.presence = 1
    }
    const surSortie = () => {
      cible.presence = 0
    }
    const dessiner = (ms: number) => {
      actuel.x += (cible.x - actuel.x) * LISSAGE
      actuel.y += (cible.y - actuel.y) * LISSAGE
      actuel.presence += (cible.presence - actuel.presence) * LISSAGE
      ctx.uniform2f(uSouris, actuel.x, actuel.y)
      ctx.uniform1f(uPresence, actuel.presence)
      ctx.uniform1f(uTemps, ms * 0.001 * VITESSE)
      ctx.drawArrays(ctx.TRIANGLE_STRIP, 0, 4)
    }

    const sansAnimation = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    let image = 0
    const boucle = (ms: number) => {
      dessiner(ms)
      image = requestAnimationFrame(boucle)
    }
    const observateur = new ResizeObserver(() => {
      redimensionner()
      if (sansAnimation) dessiner(8000) // une image fixe, redessinée seulement si la taille change
    })
    observateur.observe(canvas)
    if (!sansAnimation) {
      image = requestAnimationFrame(boucle)
      // passif : l'écouteur ne bloque jamais le défilement
      window.addEventListener('pointermove', surMouvement, { passive: true })
      document.documentElement.addEventListener('pointerleave', surSortie)
    }

    const perdu = (e: Event) => {
      e.preventDefault()
      cancelAnimationFrame(image)
    }
    canvas.addEventListener('webglcontextlost', perdu)

    return () => {
      observateur.disconnect()
      cancelAnimationFrame(image)
      window.removeEventListener('pointermove', surMouvement)
      document.documentElement.removeEventListener('pointerleave', surSortie)
      canvas.removeEventListener('webglcontextlost', perdu)
    }
  }, [])

  return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 size-full" />
}
