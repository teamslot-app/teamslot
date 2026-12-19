#!/usr/bin/env node
// Démo complète de TeamSlot sur la pile locale (docker compose) : remplit la plateforme avec 16 joueurs, 2 équipes,
// des invitations, plusieurs matchs (amis, places ouvertes, demandes, défi entre équipes), un match joué en direct
// (score, MVP, absents), le chat, les notifications et les statistiques, puis affiche un bilan OK / KO.
//
//   cd deploy && node demo/demo.mjs            (API par défaut : http://127.0.0.1:8080)
//   API=http://autre-hote:8080 node demo/demo.mjs
//
// Rejouable : les comptes existent déjà au 2e passage, le script se connecte simplement avec.
// LOCAL SEULEMENT : le match « en direct » a besoin d'un créneau qui commence dans 2 minutes ; le script l'ajoute au
// terrain de démo par `docker compose exec postgres psql` (données de démo, jamais en staging ni en production).
// N'affiche ni jeton ni secret. Le mot de passe commun des comptes de démo est affiché : ce sont de faux comptes.
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

// 127.0.0.1 et pas localhost : sous Windows, Node essaie d'abord ::1 (IPv6), où la passerelle peut ne pas écouter.
const API = (process.env.API ?? 'http://127.0.0.1:8080').replace(/\/+$/, '')
const DEPLOY = dirname(dirname(fileURLToPath(import.meta.url))) // dossier deploy/
const MOT_DE_PASSE = 'Terrain-Vert-Demo!'
const MASSIRA = 'a1000000-0000-4000-8000-000000000003' // terrain de démo qui accepte le paiement sur place
const TERRAINS = [
  'a1000000-0000-4000-8000-000000000001', // Guéliz (sur place accepté)
  MASSIRA,
]
const ATTENTE_DIRECT_S = Number(process.env.ATTENTE_DIRECT_S ?? 100) // délai avant le coup d'envoi du match en direct

// 16 joueurs de démo : surnom et numéro fixes, pour pouvoir se connecter ensuite sur le web ou le mobile.
const NOMS = [
  'Laila',
  'Sara',
  'Amira',
  'Aya',
  'Youssef',
  'Karim',
  'Mehdi',
  'Omar',
  'Salma',
  'Hamza',
  'Nadia',
  'Rayan',
  'Ilyas',
  'Imane',
  'Anas',
  'Zineb',
]
const telephone = (i) => `+2126001000${String(i + 1).padStart(2, '0')}`

let ok = 0
let ko = 0
const echecs = []
const reussi = (m) => {
  ok++
  console.log(`  OK  ${m}`)
}
const echoue = (m) => {
  ko++
  echecs.push(m)
  console.log(`  KO  ${m}`)
}
const verifie = (condition, m, detail = '') => (condition ? reussi(m) : echoue(detail ? `${m} : ${detail}` : m))
const titre = (t) => console.log(`\n== ${t} ==`)
const pause = (ms) => new Promise((r) => setTimeout(r, ms))

async function appel(methode, chemin, jeton, corps) {
  const entetes = { Accept: 'application/json' }
  if (corps !== undefined) entetes['Content-Type'] = 'application/json'
  if (jeton) entetes.Authorization = `Bearer ${jeton}`
  for (let essai = 1; ; essai++) {
    try {
      const r = await fetch(API + chemin, {
        method: methode,
        headers: entetes,
        body: corps === undefined ? undefined : JSON.stringify(corps),
        signal: AbortSignal.timeout(30_000),
      })
      const texte = await r.text()
      let data = null
      try {
        data = texte ? JSON.parse(texte) : null
      } catch {
        data = texte
      }
      return { code: r.status, data, retryAfter: Number(r.headers.get('Retry-After') ?? 0) }
    } catch (e) {
      if (essai >= 3) return { code: 0, data: String(e?.cause?.code ?? e?.cause ?? e) }
      await pause(2000)
    }
  }
}

/** Réessaie toutes les 2 s (événements Kafka asynchrones) jusqu'à ce que `test` soit vrai, 60 s au plus. */
async function attendre(fn, test, secondes = 60) {
  let r
  for (let i = 0; i < secondes / 2; i++) {
    r = await fn()
    if (test(r)) return r
    await pause(2000)
  }
  return r
}

const liste = (d) => (Array.isArray(d) ? d : [])
const court = (d) => (typeof d === 'string' ? d : JSON.stringify(d ?? '')).slice(0, 160)
const attendu = (r, code, m) => verifie(r.code === code, `${m} (${r.code})`, `${code} attendu, ${court(r.data)}`)

// ---------------------------------------------------------------------------------------------------------------
titre('0. Plateforme joignable')
{
  const r = await appel('GET', '/api/v1/venues')
  if (r.code === 0) {
    console.log(`  La passerelle ${API} ne répond pas (${r.data}).`)
    console.log(
      '  Lance d’abord : cd deploy && docker compose up -d, puis attends 1 à 2 minutes que la passerelle démarre.',
    )
    process.exit(1)
  }
  verifie(r.code === 401, `passerelle ${API} en ligne, routes protégées (${r.code})`)
}

// ---------------------------------------------------------------------------------------------------------------
titre('1. 16 joueurs : inscription ou connexion')
// La passerelle limite les connexions (5 par minute et par adresse, SCRUM-67) : on attend quand elle le demande.
let limiteVue = false
async function connexion(phone) {
  let erreursServeur = 0
  for (;;) {
    const r = await appel('POST', '/api/v1/auth/login', null, { phone, password: MOT_DE_PASSE })
    // Erreur serveur passagère (service qui redémarre, base occupée) : deux nouveaux essais avant d'abandonner.
    if (r.code >= 500 && erreursServeur < 2) {
      erreursServeur++
      console.log(`  ..  erreur ${r.code} du serveur, nouvel essai dans 5 s (${erreursServeur}/2)`)
      await pause(5000)
      continue
    }
    if (r.code !== 429) return r
    if (!limiteVue) {
      limiteVue = true
      reussi('anti force brute : la passerelle freine après 5 connexions par minute (429)')
    }
    const s = Math.max(r.retryAfter || 10, 1)
    console.log(`  ..  pause de ${s} s demandée par la passerelle`)
    await pause(s * 1000)
  }
}
const joueurs = []
for (const [i, nom] of NOMS.entries()) {
  const phone = telephone(i)
  let r = await appel('POST', '/api/v1/auth/register', null, { phone, password: MOT_DE_PASSE, displayName: nom })
  const nouveau = r.code === 201
  if (!nouveau && r.code !== 409) echoue(`inscription de ${nom} (${r.code}) ${court(r.data)}`)
  r = await connexion(phone)
  if (r.code !== 200) {
    echoue(`connexion de ${nom} (${r.code}) ${court(r.data)}`)
    continue
  }
  const jeton = r.data.accessToken
  const moi = await appel('GET', '/api/v1/users/me', jeton)
  joueurs.push({ nom, phone, jeton, id: moi.data?.id })
  reussi(`${nom} ${nouveau ? 'inscrit(e)' : 'déjà inscrit(e)'} et connecté(e)`)
}
if (joueurs.length < NOMS.length) {
  console.log('  Tous les comptes sont nécessaires : arrêt.')
  process.exit(1)
}
const J = Object.fromEntries(joueurs.map((j) => [j.nom, j]))
{
  const r = await appel('GET', `/api/v1/users?displayName=${encodeURIComponent('Kar')}`, J.Laila.jeton)
  verifie(
    r.code === 200 && r.data.some((u) => u.id === J.Karim.id),
    'recherche d’un joueur par surnom (« Kar » trouve Karim)',
    `${r.code} ${court(r.data)}`,
  )
  const anonyme = await appel('GET', '/api/v1/users/me')
  attendu(anonyme, 401, 'profil sans jeton refusé')
}

// ---------------------------------------------------------------------------------------------------------------
titre('2. Équipes : création, invitations, réponses')
{
  // team-service ne tourne qu'avec le profil teams : sans lui, la suite n'a pas de sens.
  const r = await appel('GET', '/api/v1/teams', J.Laila.jeton)
  if (r.code !== 200 || !Array.isArray(r.data)) {
    console.log(`  Le service des équipes ne répond pas (${r.code}). Dans deploy/.env :`)
    console.log(
      '    COMPOSE_PROFILES=teams,chat,search,review et TEAMS_ENABLED=true, CHAT_ENABLED=true, SEARCH_ENABLED=true',
    )
    console.log('    (avec TEAM_DB_PASSWORD, MESSAGING_DB_PASSWORD, SEARCH_DB_PASSWORD, REVIEW_DB_PASSWORD remplis)')
    console.log('  puis : docker compose up -d --build, attendre 2 minutes et relancer la démo.')
    process.exit(1)
  }
}
async function equipeDe(capitaine, nom, ville, bio) {
  const mes = await appel('GET', '/api/v1/teams', capitaine.jeton)
  const existante = liste(mes.data).find((t) => t.name === nom)
  if (existante) {
    reussi(`${capitaine.nom} a déjà l’équipe « ${nom} »`)
    return existante
  }
  const r = await appel('POST', '/api/v1/teams', capitaine.jeton, { name: nom, city: ville, bio })
  attendu(r, 201, `${capitaine.nom} crée « ${nom} » et en devient capitaine`)
  return r.data
}
const lions = await equipeDe(
  J.Laila,
  'Les Lions de l’Atlas',
  'Marrakech',
  'Le jeudi soir à Guéliz, toujours fair-play.',
)
const etoiles = await equipeDe(J.Sara, 'Étoiles de Guéliz', 'Marrakech', 'Jeu rapide, une passe de plus.')

async function inviterEtRepondre(capitaine, equipe, membres, refuse) {
  const avant = await appel('GET', `/api/v1/teams/${equipe.id}`, capitaine.jeton)
  const deja = new Set((avant.data?.members ?? []).map((m) => m.userId))
  for (const m of [...membres, ...(refuse ? [refuse] : [])]) {
    if (deja.has(m.id)) {
      reussi(`${m.nom} est déjà dans « ${equipe.name} »`)
      continue
    }
    const r = await appel('POST', `/api/v1/teams/${equipe.id}/invitations`, capitaine.jeton, { userId: m.id })
    if (r.code !== 201 && r.code !== 409) echoue(`${capitaine.nom} invite ${m.nom} (${r.code}) ${court(r.data)}`)
    const invits = await appel('GET', '/api/v1/invitations', m.jeton)
    const invit = liste(invits.data).find((x) => x.teamId === equipe.id)
    if (!invit) {
      echoue(`${m.nom} ne voit pas l’invitation de « ${equipe.name} »`)
      continue
    }
    const action = m === refuse ? 'decline' : 'accept'
    const rep = await appel('POST', `/api/v1/invitations/${invit.id}/${action}`, m.jeton)
    verifie(
      rep.code === 200 || rep.code === 204,
      `${m.nom} ${action === 'accept' ? 'accepte' : 'refuse'} l’invitation de ${capitaine.nom} (${rep.code})`,
      court(rep.data),
    )
  }
  const apres = await appel('GET', `/api/v1/teams/${equipe.id}`, capitaine.jeton)
  const n = apres.data?.members?.length ?? 0
  verifie(n === membres.length + 1, `« ${equipe.name} » compte ${n} membres (capitaine compris)`)
  if (refuse) {
    verifie(
      !(apres.data?.members ?? []).some((x) => x.userId === refuse.id),
      `${refuse.nom}, qui a refusé, n’est pas dans l’équipe`,
    )
  }
}
await inviterEtRepondre(J.Laila, lions, [J.Amira, J.Aya, J.Youssef, J.Karim, J.Mehdi], J.Zineb)
await inviterEtRepondre(J.Sara, etoiles, [J.Omar, J.Salma, J.Hamza, J.Nadia, J.Rayan], null)
{
  const r = await appel('POST', `/api/v1/teams/${lions.id}/invitations`, J.Amira.jeton, { userId: J.Anas.id })
  verifie(r.code === 403, `un simple membre ne peut pas inviter (${r.code})`, court(r.data))
}

// ---------------------------------------------------------------------------------------------------------------
titre('3. Terrains, créneaux et recherche')
{
  const r = await appel('GET', '/api/v1/venues?size=50', J.Laila.jeton)
  verifie(r.code === 200, `liste des terrains (${r.code})`)
  // Recherche autour de Guéliz, rayon 5 km (search-service, profil search)
  const s = await attendre(
    () => appel('GET', '/api/v1/search/venues?lat=31.634&lon=-8.010&radius=5000', J.Laila.jeton),
    (x) => x.code !== 200 || JSON.stringify(x.data).includes('Démo'),
    20,
  )
  if (s.code === 404 || s.code === 503 || s.code === 0) console.log(`  --  recherche non démarrée (${s.code}), ignorée`)
  else
    verifie(
      s.code === 200 && JSON.stringify(s.data).includes('Démo'),
      `recherche des terrains à moins de 5 km de Guéliz, carte comprise (${s.code})`,
      court(s.data),
    )
}

const creneauxPris = new Set()
async function creneauLibre(jeton) {
  for (let j = 1; j <= 30; j++) {
    const jour = new Date(Date.now() + 86_400_000 * j).toISOString().slice(0, 10)
    for (const terrain of TERRAINS) {
      const r = await appel('GET', `/api/v1/venues/${terrain}/slots?date=${jour}`, jeton)
      const libre = (r.data ?? []).find?.((c) => c.available && !creneauxPris.has(c.id))
      if (libre) {
        creneauxPris.add(libre.id)
        return { ...libre, terrain, jour }
      }
    }
  }
  return null
}

async function payer(match, jeton, qui) {
  await attendre(
    () => appel('GET', `/api/v1/payments/${match}`, jeton),
    (r) => r.code === 200,
  )
  let r = await appel('POST', `/api/v1/payments/${match}/online`, jeton)
  if (r.code === 200) {
    reussi(`${qui} paie en ligne (paiement simulé : Stripe n’est pas configuré)`)
    return 'ONLINE'
  }
  // Stripe configuré : le paiement en ligne passe par la page Stripe (à faire dans le navigateur) ; ici, sur place.
  r = await appel('POST', `/api/v1/payments/${match}/on-site`, jeton)
  verifie(
    r.code === 200,
    `${qui} choisit le paiement sur place (Stripe se teste dans le navigateur) (${r.code})`,
    court(r.data),
  )
  return 'ON_SITE'
}

const confirme = (match, jeton) =>
  attendre(
    () => appel('GET', `/api/v1/matches/${match}`, jeton),
    (r) => r.data?.status === 'CONFIRMED',
  )

// ---------------------------------------------------------------------------------------------------------------
titre('4. Match entre amis : Laila réserve, ajoute ses amis, ouvre des places')
let matchAmis
{
  const c = await creneauLibre(J.Laila.jeton)
  if (!c) echoue('aucun créneau libre sur 30 jours')
  const r = await appel('POST', '/api/v1/matches', J.Laila.jeton, { slotId: c.id })
  attendu(r, 201, `Laila réserve le ${c.jour} et crée le match`)
  matchAmis = r.data.id
  for (const m of [J.Amira, J.Aya, J.Youssef, J.Imane]) {
    const a = await appel('POST', `/api/v1/matches/${matchAmis}/participants`, J.Laila.jeton, { userId: m.id })
    attendu(a, 201, `Laila ajoute ${m.nom}`)
  }
  const g = await appel('POST', `/api/v1/matches/${matchAmis}/participants`, J.Laila.jeton, { guestName: 'Driss' })
  attendu(g, 201, 'Laila ajoute un ami sans compte (Driss)')
  const d = await appel('POST', `/api/v1/matches/${matchAmis}/participants`, J.Amira.jeton, { guestName: 'Intrus' })
  attendu(d, 403, 'un participant ne peut pas ajouter de joueur')
  await payer(matchAmis, J.Laila.jeton, 'Laila')
  const ok1 = await confirme(matchAmis, J.Laila.jeton)
  verifie(ok1.data?.status === 'CONFIRMED', 'match confirmé après le paiement (Kafka)', ok1.data?.status)

  const o = await appel('POST', `/api/v1/matches/${matchAmis}/open-spots`, J.Laila.jeton, { openSpots: 3 })
  attendu(o, 200, 'Laila ouvre 3 places à des inconnus')
  const ouverts = await appel('GET', `/api/v1/matches/open?date=${c.jour}`, J.Anas.jeton)
  verifie(
    (ouverts.data ?? []).some?.((x) => x.id === matchAmis),
    'Anas voit le match dans « Matchs ouverts »',
    court(ouverts.data),
  )
  for (const m of [J.Anas, J.Ilyas, J.Zineb]) {
    const j = await appel('POST', `/api/v1/matches/${matchAmis}/join`, m.jeton)
    attendu(j, 202, `${m.nom} demande à rejoindre`)
  }
  const dem = await appel('GET', `/api/v1/matches/${matchAmis}/join-requests`, J.Laila.jeton)
  verifie((dem.data ?? []).length >= 3, `Laila voit ${(dem.data ?? []).length} demandes`)
  for (const m of [J.Anas, J.Ilyas]) {
    const a = await appel('POST', `/api/v1/matches/${matchAmis}/join-requests/${m.id}/accept`, J.Laila.jeton)
    attendu(a, 200, `Laila accepte ${m.nom}`)
  }
  const s = await appel('POST', `/api/v1/matches/${matchAmis}/split?strategy=random`, J.Laila.jeton)
  attendu(
    s,
    200,
    `répartition aléatoire en deux équipes (${s.data?.sideA?.length ?? 0} contre ${s.data?.sideB?.length ?? 0})`,
  )
  const mes = await appel('GET', '/api/v1/matches', J.Anas.jeton)
  verifie(
    liste(mes.data).some?.((x) => x.id === matchAmis),
    'le match apparaît dans « Mes matchs » d’Anas',
  )
}

// ---------------------------------------------------------------------------------------------------------------
titre('5. Discussion du match')
{
  const messages = [
    [J.Laila, 'Salam tout le monde, rendez-vous 15 min avant au terrain !'],
    [J.Amira, 'Je ramène les chasubles 👍'],
    [J.Anas, 'Merci de m’avoir accepté, j’arrive en tram.'],
  ]
  let envoyes = 0
  // Le joueur accepté rejoint la discussion par un événement Kafka (match.join_accepted) : quelques secondes.
  await attendre(
    () => appel('GET', `/api/v1/matches/${matchAmis}/messages`, J.Anas.jeton),
    (x) => x.code !== 403,
    30,
  )
  for (const [m, texte] of messages) {
    const r = await appel('POST', `/api/v1/matches/${matchAmis}/messages`, m.jeton, {
      clientMessageId: randomUUID(),
      content: texte,
    })
    if (r.code === 404 || r.code === 503 || r.code === 0) {
      console.log(`  --  discussion non démarrée (profil chat absent, ${r.code}), ignorée`)
      break
    }
    if (r.code === 201 || r.code === 200) envoyes++
    else echoue(`${m.nom} écrit dans la discussion (${r.code}) ${court(r.data)}`)
  }
  if (envoyes) {
    reussi(`${envoyes} messages envoyés dans la discussion`)
    const lus = await appel('GET', `/api/v1/matches/${matchAmis}/messages`, J.Ilyas.jeton)
    verifie(lus.code === 200, `Ilyas lit la discussion (${lus.code})`)
    const intrus = await appel('GET', `/api/v1/matches/${matchAmis}/messages`, J.Rayan.jeton)
    verifie(intrus.code === 403 || intrus.code === 404, `Rayan, hors du match, ne la lit pas (${intrus.code})`)
  }
}

// ---------------------------------------------------------------------------------------------------------------
titre('6. Défi entre équipes : les Lions défient, les Étoiles relèvent')
let matchDefi
{
  const c = await creneauLibre(J.Laila.jeton)
  const r = await appel('POST', '/api/v1/matches', J.Laila.jeton, { slotId: c.id })
  attendu(r, 201, `Laila réserve le ${c.jour} pour un défi`)
  matchDefi = r.data.id
  await payer(matchDefi, J.Laila.jeton, 'Laila')
  const p = await appel('POST', `/api/v1/matches/${matchDefi}/challenge`, J.Laila.jeton, {
    teamId: lions.id,
    visibility: 'PUBLIC',
  })
  attendu(p, 200, 'Laila publie un défi public avec les Lions')
  const liste = await appel('GET', '/api/v1/matches/challenges', J.Sara.jeton)
  verifie(
    (liste.data ?? []).some?.((d) => d.matchId === matchDefi),
    'Sara voit le défi dans « Défis à relever »',
    court(liste.data),
  )
  const mien = await appel('GET', '/api/v1/matches/challenges', J.Laila.jeton)
  verifie(!(mien.data ?? []).some?.((d) => d.matchId === matchDefi), 'Laila ne voit pas son propre défi à relever')
  const a = await appel('POST', `/api/v1/matches/${matchDefi}/challenge/accept`, J.Sara.jeton, { teamId: etoiles.id })
  attendu(a, 200, 'Sara accepte le défi avec les Étoiles')
  const etat = await appel('GET', `/api/v1/matches/${matchDefi}/competition`, J.Laila.jeton)
  verifie(
    etat.data?.challenge?.status === 'ACCEPTED',
    'le match est maintenant Lions contre Étoiles',
    court(etat.data?.challenge),
  )
}

// ---------------------------------------------------------------------------------------------------------------
titre('7. Match joué en direct : Lions contre Étoiles, score, MVP et absents')
let matchDirect
direct: {
  // Créneau d'une heure (règle des terrains) qui commence dans ATTENTE_DIRECT_S secondes (données de démo locales, terrains qui acceptent
  // le paiement sur place). Les créneaux de démo libres qui le chevauchent sont retirés ; un créneau réservé n'est
  // jamais touché : on essaie alors un autre terrain (3 terrains : la démo se rejoue 3 fois par heure).
  const debut = new Date(Date.now() + ATTENTE_DIRECT_S * 1000)
  debut.setUTCMilliseconds(0)
  const fin = new Date(debut.getTime() + 3_600_000)
  const id = randomUUID()
  let ajoute = false
  let erreur = ''
  for (const terrain of [MASSIRA, TERRAINS[0], 'a1000000-0000-4000-8000-000000000002']) {
    const plage = `tstzrange('${debut.toISOString()}', '${fin.toISOString()}')`
    const sql =
      `DELETE FROM slot s WHERE s.venue_id = '${terrain}' AND tstzrange(s.start_at, s.end_at) && ${plage} ` +
      `AND NOT EXISTS (SELECT 1 FROM slot_reservation r WHERE r.slot_id = s.id); ` +
      `INSERT INTO slot (id, venue_id, start_at, end_at) VALUES ('${id}', '${terrain}', '${debut.toISOString()}', '${fin.toISOString()}');`
    try {
      execFileSync(
        'docker',
        [
          'compose',
          'exec',
          '-T',
          'postgres',
          'psql',
          '-q',
          '-U',
          'pgadmin',
          '-d',
          'venue',
          '-v',
          'ON_ERROR_STOP=1',
          '-c',
          sql,
        ],
        { cwd: DEPLOY, stdio: ['ignore', 'ignore', 'pipe'] },
      )
      ajoute = true
      break
    } catch (e) {
      erreur = String(e.stderr ?? e).slice(0, 200)
    }
  }
  verifie(ajoute, `créneau de démo ajouté : coup d’envoi à ${debut.toISOString().slice(11, 19)} UTC`, erreur)
  const r = await appel('POST', '/api/v1/matches', J.Laila.jeton, { slotId: id })
  attendu(r, 201, 'Laila crée le match en direct')
  matchDirect = r.data?.id
  if (!matchDirect) {
    console.log('  --  match en direct impossible : étapes 7 et 8 (score, MVP, statistiques) ignorées')
    break direct
  }
  const joueursMatch = [J.Amira, J.Aya, J.Youssef, J.Karim, J.Sara, J.Omar, J.Salma, J.Hamza, J.Nadia]
  const participants = {}
  for (const m of joueursMatch) {
    const a = await appel('POST', `/api/v1/matches/${matchDirect}/participants`, J.Laila.jeton, { userId: m.id })
    if (a.code !== 201) echoue(`ajout de ${m.nom} (${a.code}) ${court(a.data)}`)
  }
  reussi(`${joueursMatch.length + 1} joueurs dans le match (5 Lions, 5 Étoiles)`)
  await payer(matchDirect, J.Laila.jeton, 'Laila')
  const ok2 = await confirme(matchDirect, J.Laila.jeton)
  verifie(ok2.data?.status === 'CONFIRMED', 'match en direct confirmé', ok2.data?.status)
  attendu(
    await appel('POST', `/api/v1/matches/${matchDirect}/challenge`, J.Laila.jeton, {
      teamId: lions.id,
      visibility: 'PUBLIC',
    }),
    200,
    'Laila lance le défi des Lions',
  )
  attendu(
    await appel('POST', `/api/v1/matches/${matchDirect}/challenge/accept`, J.Sara.jeton, { teamId: etoiles.id }),
    200,
    'Sara le relève avec les Étoiles',
  )
  const trop = await appel('POST', `/api/v1/matches/${matchDirect}/result`, J.Laila.jeton, { scoreA: 1, scoreB: 0 })
  attendu(trop, 409, 'score refusé avant le coup d’envoi')

  const attente = Math.max(0, debut.getTime() - Date.now() + 3000)
  console.log(`  ..  attente du coup d’envoi (${Math.round(attente / 1000)} s)`)
  await pause(attente)

  const p = await appel('GET', `/api/v1/matches/${matchDirect}/participants`, J.Laila.jeton)
  for (const x of p.data ?? []) if (x.userId) participants[x.userId] = x.id
  const absent = await appel('POST', `/api/v1/matches/${matchDirect}/no-shows`, J.Laila.jeton, {
    participantIds: [participants[J.Nadia.id]],
  })
  verifie(
    absent.code === 200 || absent.code === 204,
    `Laila signale Nadia absente (avant de valider le score) (${absent.code})`,
    court(absent.data),
  )
  const sA = await appel('POST', `/api/v1/matches/${matchDirect}/result`, J.Laila.jeton, { scoreA: 3, scoreB: 2 })
  verifie(
    sA.code === 200 && sA.data?.status === 'SUBMITTED',
    `Laila (capitaine des Lions) saisit 3-2 (${sA.code})`,
    court(sA.data),
  )
  const sB = await appel('POST', `/api/v1/matches/${matchDirect}/result`, J.Sara.jeton, { scoreA: 3, scoreB: 2 })
  verifie(
    sB.code === 200 && sB.data?.status === 'CONFIRMED',
    `Sara (capitaine des Étoiles) confirme 3-2 : score validé (${sB.code})`,
    court(sB.data),
  )

  // Vote du joueur du match : la majorité vote pour Amira.
  const votants = [J.Laila, J.Aya, J.Youssef, J.Sara, J.Omar, J.Karim]
  let votes = 0
  for (const v of votants) {
    const cible = v === J.Amira ? J.Aya : J.Amira
    const r2 = await appel('POST', `/api/v1/matches/${matchDirect}/mvp-votes`, v.jeton, {
      candidateParticipantId: participants[cible.id],
    })
    if (r2.code === 204 || r2.code === 200 || r2.code === 201) votes++
    else echoue(`${v.nom} vote (${r2.code}) ${court(r2.data)}`)
  }
  verifie(votes === votants.length, `${votes} votes pour le joueur du match`)
  const soi = await appel('POST', `/api/v1/matches/${matchDirect}/mvp-votes`, J.Amira.jeton, {
    candidateParticipantId: participants[J.Amira.id],
  })
  verifie(soi.code === 400 || soi.code === 409, `on ne vote pas pour soi-même (${soi.code})`)
  const etat = await appel('GET', `/api/v1/matches/${matchDirect}/competition`, J.Amira.jeton)
  verifie(etat.code === 200, `état du match après la rencontre (${etat.code})`, court(etat.data))
}

// ---------------------------------------------------------------------------------------------------------------
titre('8. Statistiques des joueurs et des équipes')
if (matchDirect) {
  const statsAmira = await attendre(
    () => appel('GET', '/api/v1/players/me/stats', J.Amira.jeton),
    (r) => r.code === 200 && r.data?.wins >= 1,
  )
  if (statsAmira.code === 404 || statsAmira.code === 503 || statsAmira.code === 0) {
    console.log(`  --  statistiques non démarrées (profil review absent, ${statsAmira.code}), ignorées`)
  } else {
    verifie(
      statsAmira.data?.wins >= 1,
      `Amira (Lions, vainqueurs 3-2) : ${statsAmira.data?.matchesPlayed} match(s), ${statsAmira.data?.wins} victoire(s)`,
      court(statsAmira.data),
    )
    const lionsStats = await attendre(
      () => appel('GET', `/api/v1/team-stats/${lions.id}`, J.Laila.jeton),
      (r) => r.data?.matchesPlayed >= 1,
    )
    verifie(
      lionsStats.data?.wins >= 1,
      `Lions : ${lionsStats.data?.matchesPlayed} match(s), ${lionsStats.data?.wins} victoire(s), ${lionsStats.data?.goalsFor} buts marqués`,
      court(lionsStats.data),
    )
    const etoilesStats = await appel('GET', `/api/v1/team-stats/${etoiles.id}`, J.Sara.jeton)
    verifie(
      etoilesStats.data?.losses >= 1,
      `Étoiles : ${etoilesStats.data?.losses} défaite(s), ${etoilesStats.data?.goalsAgainst} buts encaissés`,
      court(etoilesStats.data),
    )
    const nadia = await attendre(
      () => appel('GET', '/api/v1/players/me/stats', J.Nadia.jeton),
      (r) => r.data?.noShowCount >= 1,
      30,
    )
    verifie(
      nadia.data?.noShowCount >= 1,
      `Nadia voit son absence dans ses statistiques (${nadia.data?.noShowCount})`,
      court(nadia.data),
    )
  }
}

// ---------------------------------------------------------------------------------------------------------------
titre('9. Notifications')
{
  const n = await attendre(
    () => appel('GET', '/api/v1/notifications', J.Anas.jeton),
    (r) => JSON.stringify(r.data ?? '').includes('MATCH_JOIN_ACCEPTED'),
  )
  verifie(JSON.stringify(n.data ?? '').includes('MATCH_JOIN_ACCEPTED'), 'Anas est prévenu que sa demande est acceptée')
  const a = await appel('GET', '/api/v1/notifications', J.Amira.jeton)
  verifie(
    a.code === 200 && (a.data?.length ?? a.data?.items?.length ?? 0) > 0,
    `Amira a ${a.data?.length ?? a.data?.items?.length ?? 0} notification(s)`,
  )
}

// ---------------------------------------------------------------------------------------------------------------
titre('10. Annulation : le créneau est libéré')
{
  const c = await creneauLibre(J.Karim.jeton)
  const r = await appel('POST', '/api/v1/matches', J.Karim.jeton, { slotId: c.id })
  attendu(r, 201, `Karim réserve le ${c.jour}`)
  const mode = await payer(r.data.id, J.Karim.jeton, 'Karim')
  attendu(
    await appel('POST', `/api/v1/matches/${r.data.id}/cancel`, J.Amira.jeton),
    403,
    'un autre joueur ne peut pas annuler',
  )
  attendu(await appel('POST', `/api/v1/matches/${r.data.id}/cancel`, J.Karim.jeton), 204, 'Karim annule son match')
  const libre = await attendre(
    () => appel('GET', `/api/v1/venues/${c.terrain}/slots?date=${c.jour}`, J.Karim.jeton),
    (x) => (x.data ?? []).some?.((s) => s.id === c.id && s.available),
  )
  verifie(
    (libre.data ?? []).some?.((s) => s.id === c.id && s.available),
    'le créneau est de nouveau libre',
  )
  if (mode === 'ONLINE') {
    const remb = await attendre(
      () => appel('GET', `/api/v1/payments/${r.data.id}`, J.Karim.jeton),
      (x) => x.data?.status === 'REFUNDED',
    )
    verifie(remb.data?.status === 'REFUNDED', 'le paiement en ligne est remboursé')
  }
}

// ---------------------------------------------------------------------------------------------------------------
console.log(`\n== RÉSULTAT : ${ok} OK / ${ko} KO ==`)
if (ko) for (const e of echecs) console.log(`  KO  ${e}`)
console.log(`
Comptes de démo (mot de passe commun : ${MOT_DE_PASSE}) :
${joueurs.map((j) => `  ${j.nom.padEnd(8)} ${j.phone}`).join('\n')}

À regarder sur le web (http://localhost:3000) :
  - Laila : « Mes matchs » (3 matchs), « Équipes » (Lions de l’Atlas, avec le bilan), fiche du match en direct
  - Sara : « Équipes » (Étoiles de Guéliz) ; Amira : « Profil » (statistiques, élue joueuse du match)
  - Anas : « Notifications » (demande acceptée) ; Nadia : « Profil » (une absence)
`)
process.exit(ko ? 1 : 0)
