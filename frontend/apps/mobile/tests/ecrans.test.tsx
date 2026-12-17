import { fireEvent, render, screen } from '@testing-library/react-native'

import { router } from 'expo-router'

import Accueil from '../app/index'
import Connexion from '../app/connexion'
import Inscription from '../app/inscription'
import { ErreurAuth, ErreurEmailNonVerifie, seConnecter } from '../src/auth/actions'

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  Redirect: () => null,
}))
jest.mock('../src/auth/actions', () => {
  const vrai = jest.requireActual('../src/auth/actions')
  return { ...vrai, seConnecter: jest.fn() }
})

const seConnecterSimule = seConnecter as jest.MockedFunction<typeof seConnecter>

describe('écrans d’authentification', () => {
  beforeEach(() => jest.clearAllMocks())

  it('accueil : deux actions, S’inscrire et Se connecter', async () => {
    await render(<Accueil />)

    await fireEvent.press(screen.getByRole('button', { name: 'Se connecter' }))

    expect(router.push).toHaveBeenCalledWith('/connexion')
    expect(screen.getByRole('button', { name: "S'inscrire" })).toBeOnTheScreen()
  })

  it('connexion refusée : message d’erreur et mot de passe vidé', async () => {
    seConnecterSimule.mockRejectedValue(new ErreurAuth('Téléphone ou mot de passe incorrect'))
    await render(<Connexion />)
    await fireEvent.changeText(screen.getByLabelText('Téléphone'), '06 12 34 56 78')
    await fireEvent.changeText(screen.getByLabelText('Mot de passe'), 'faux')

    await fireEvent.press(screen.getByRole('button', { name: 'Se connecter' }))

    expect(seConnecterSimule).toHaveBeenCalledWith('+212612345678', 'faux')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Téléphone ou mot de passe incorrect/,
    )
    expect(screen.getByLabelText('Mot de passe').props.value).toBe('')
  })

  it('e-mail non vérifié : direction l’écran du code', async () => {
    seConnecterSimule.mockRejectedValue(
      new ErreurEmailNonVerifie("Ton e-mail n'est pas encore vérifié."),
    )
    await render(<Connexion />)

    await fireEvent.press(screen.getByRole('button', { name: 'Se connecter' }))

    expect(router.push).toHaveBeenCalledWith('/verification')
  })

  it('inscription : on ne passe pas à l’étape 2 tant que l’étape 1 est fausse', async () => {
    await render(<Inscription />)

    await fireEvent.press(screen.getByRole('button', { name: 'Continuer' }))

    expect(screen.getByText('Entre le nom que verront tes coéquipiers.')).toBeOnTheScreen()
    expect(screen.getByText('Entre ta date de naissance.')).toBeOnTheScreen()
    expect(screen.getByText('Étape 1 sur 3')).toBeOnTheScreen()
  })

  it('inscription : étape 1 correcte → étape 2, Retour garde la saisie', async () => {
    await render(<Inscription />)
    await fireEvent.changeText(screen.getByLabelText('Nom affiché'), 'Yassir')
    await fireEvent.changeText(screen.getByLabelText('Date de naissance'), '17042001')

    await fireEvent.press(screen.getByRole('button', { name: 'Continuer' }))
    expect(screen.getByText('Étape 2 sur 3')).toBeOnTheScreen()

    await fireEvent.press(screen.getByRole('link', { name: 'Retour' }))
    expect(screen.getByLabelText('Nom affiché').props.value).toBe('Yassir')
    expect(screen.getByLabelText('Date de naissance').props.value).toBe('17/04/2001')
  })
})
