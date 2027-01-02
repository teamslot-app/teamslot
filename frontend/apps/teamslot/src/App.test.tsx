import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import App from './App'
import { AuthProvider } from '@teamslot/ui/auth/AuthContext'

function ouvrir(chemin: string) {
  return render(
    <MemoryRouter initialEntries={[chemin]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  )
}

afterEach(cleanup)

describe('accueil', () => {
  it("l'accroche part du problème du visiteur, et couvre tout le Maroc", () => {
    ouvrir('/')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Fini les 40 messages pour un 5 contre 5.')
    expect(screen.getByText(/Partout au Maroc, en quelques minutes/)).toBeTruthy()
  })

  it('le bandeau cite des villes de tout le Maroc, du nord au sud, une seule fois pour les lecteurs d’écran', () => {
    ouvrir('/')
    const villes = within(screen.getByRole('list', { name: 'Partout au Maroc' }))
      .getAllByRole('listitem')
      .map((v) => v.textContent)
    expect(villes).toEqual(expect.arrayContaining(['Tanger', 'Casablanca', 'Marrakech', 'Oujda', 'Laâyoune', 'Dakhla']))
    expect(villes.length).toBeGreaterThan(10)
  })

  it("le bouton principal de l'accroche mène à l'inscription", async () => {
    ouvrir('/')
    const accroche = screen.getByRole('heading', { level: 1 }).closest('section') as HTMLElement
    await userEvent.click(within(accroche).getByRole('link', { name: 'Créer mon compte' }))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Créer un compte')
  })

  it('« Se connecter » mène à la connexion', async () => {
    ouvrir('/')
    await userEvent.click(screen.getByRole('link', { name: 'Se connecter' }))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Connexion')
  })

  it("une adresse inconnue renvoie à l'accueil", () => {
    ouvrir('/nimporte-quoi')
    expect(screen.getAllByRole('link', { name: 'Créer mon compte' }).length).toBeGreaterThan(0)
  })

  it('présente chaque section, numérotée, avec un vrai titre', () => {
    ouvrir('/')
    const titres = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(titres).toEqual([
      'Partout au Maroc. Du nord au sud, ton prochain terrain.',
      'Moins d’organisation. Plus de foot.',
      'Un match en tête ? Quelques clics suffisent.',
      'Du créneau au coup d’envoi, tout est suivi.',
      'Tout ton match, au même endroit.',
      'Trois étapes. Pas une de plus.',
      'Les plans changent. Nos règles, non.',
      'Tu te demandes sûrement ça.',
      'Ton prochain match commence ici.',
    ])
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(
      expect.arrayContaining([
        'Avant',
        'Avec TeamSlot',
        'Complète ton équipe',
        'Paie ta part',
        'Ton numéro reste privé',
      ]),
    )
  })

  it('« de l’idée au match » : la phrase reste lisible en entier, et les champs à remplir sont listés', () => {
    ouvrir('/')
    expect(screen.getByText(/Exemple de match que tu as en tête/).closest('p')?.textContent).toContain(
      'Foot 5c5 jeudi 20h à Guéliz, il nous manque 2.',
    )
    const etiquettes = within(screen.getByRole('list', { name: 'Ce que tu renseignes dans TeamSlot' })).getAllByRole('listitem')
    expect(etiquettes.map((e) => e.textContent)).toEqual([
      'Format5 contre 5',
      'CréneauJeudi · 20:00',
      'QuartierGuéliz',
      'Places ouvertes2 joueurs',
    ])
  })

  it('le fil du match est un exemple signalé, qui finit par « Match prêt »', () => {
    ouvrir('/')
    const fil = screen.getByRole('figure', { name: 'Exemple de fil de match' })
    expect(fil.textContent).toMatch(/^Exemple/)
    expect(within(fil).getAllByRole('listitem').at(-1)?.textContent).toContain('Match prêt')
  })

  it('« Comment ça marche » : des onglets utilisables au clavier (flèches, Début, Fin)', async () => {
    ouvrir('/')
    const liste = screen.getByRole('tablist', { name: 'Les étapes' })
    const onglets = within(liste).getAllByRole('tab')
    expect(onglets.map((o) => o.textContent)).toEqual(['01Trouve', '02Organise', '03Joue'])
    expect(onglets[0].getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('tabpanel').textContent).toContain('Cherche par ville')

    onglets[0].focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(document.activeElement).toBe(onglets[1])
    expect(onglets[1].getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('tabpanel').textContent).toContain('Invite ta bande')
    await userEvent.keyboard('{End}')
    expect(onglets[2].getAttribute('aria-selected')).toBe('true')
    await userEvent.keyboard('{ArrowRight}')
    expect(onglets[0].getAttribute('aria-selected')).toBe('true')
    expect(onglets[1].tabIndex).toBe(-1)
  })

  it('les questions fréquentes s’ouvrent au clic', async () => {
    ouvrir('/')
    const question = screen.getByText('Et si un joueur annule ?').closest('details') as HTMLDetailsElement
    expect(question.open).toBe(false)
    await userEvent.click(screen.getByText('Et si un joueur annule ?'))
    expect(question.open).toBe(true)
  })

  it('aucune donnée inventée présentée comme réelle : exemples signalés, ni avis, ni logos, ni chiffre d’utilisateurs', () => {
    const { container } = ouvrir('/')
    // le bloc « Exemple de réservation » a été retiré du héros (seule la sphère reste)
    expect(screen.queryByRole('complementary', { name: 'Exemple de réservation' })).toBeNull()
    expect(screen.getByText(/Illustration/)).toBeTruthy()
    expect(container.textContent).not.toMatch(/★|avis|utilisateurs|joueurs inscrits|clients|ils nous font confiance/i)
  })

  it('« Comment ça marche » et « Questions » mènent à leur section', () => {
    ouvrir('/')
    expect(screen.getByRole('link', { name: 'Comment ça marche' }).getAttribute('href')).toBe('#comment')
    expect(screen.getByRole('link', { name: 'Questions' }).getAttribute('href')).toBe('#questions')
    expect(document.getElementById('comment')).toBeTruthy()
    expect(document.getElementById('questions')).toBeTruthy()
  })

  it('sans WebGL (ou animations réduites) : sphère dessinée et décorative, ni 3D, ni écran d’ouverture, ni image', () => {
    const { container } = ouvrir('/')
    expect(container.querySelector('canvas')).toBeNull()
    expect(container.querySelector('.sphere-css')?.getAttribute('aria-hidden')).toBe('true')
    expect(container.querySelector('.coup-d-envoi')).toBeNull()
    expect(screen.queryByText(/Fais défiler/)).toBeNull()
    expect(container.querySelector('img:not([alt="TeamSlot"])')).toBeNull() // seul le logo est une image
  })
})
