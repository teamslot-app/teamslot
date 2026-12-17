import { render, screen } from '@testing-library/react-native'

import Accueil from '../app/index'

describe('Accueil (squelette)', () => {
  it('affiche le nom de l’application et le message provisoire', async () => {
    await render(<Accueil />)

    expect(screen.getByRole('header', { name: 'TeamSlot' })).toBeOnTheScreen()
    expect(screen.getByText('Application joueur en préparation.')).toBeOnTheScreen()
  })
})
