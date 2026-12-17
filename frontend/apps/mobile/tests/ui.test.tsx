import { fireEvent, render, screen } from '@testing-library/react-native'

import { Alerte } from '../src/ui/Alerte'
import { Bouton } from '../src/ui/Bouton'
import { Champ } from '../src/ui/Champ'
import { Chargement } from '../src/ui/Chargement'
import { EnTetePage } from '../src/ui/EnTetePage'

describe('composants du thème Terrain de nuit', () => {
  it('Bouton : annoncé comme bouton et appelle onPress', async () => {
    const onPress = jest.fn()
    await render(<Bouton libelle="Réserver" onPress={onPress} />)

    await fireEvent.press(screen.getByRole('button', { name: 'Réserver' }))

    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it('Bouton désactivé : n’appelle pas onPress', async () => {
    const onPress = jest.fn()
    await render(<Bouton libelle="Réserver" onPress={onPress} desactive />)

    await fireEvent.press(screen.getByRole('button', { name: 'Réserver' }))

    expect(onPress).not.toHaveBeenCalled()
  })

  it('Champ : libellé visible, erreur affichée sous le champ', async () => {
    await render(<Champ libelle="Surnom" erreur="Choisis un surnom." />)

    expect(screen.getByText('Surnom')).toBeOnTheScreen()
    expect(screen.getByLabelText('Surnom')).toBeOnTheScreen()
    expect(screen.getByText('Choisis un surnom.')).toBeOnTheScreen()
  })

  it('Champ mot de passe : masqué par défaut, bouton Afficher / Masquer', async () => {
    await render(<Champ libelle="Mot de passe" motDePasse />)
    const saisie = screen.getByLabelText('Mot de passe')
    expect(saisie.props.secureTextEntry).toBe(true)

    await fireEvent.press(screen.getByRole('button', { name: 'Afficher le mot de passe' }))

    expect(screen.getByLabelText('Mot de passe').props.secureTextEntry).toBe(false)
    expect(screen.getByRole('button', { name: 'Masquer le mot de passe' })).toBeOnTheScreen()
  })

  it('Alerte : annoncée comme alerte, avec un texte', async () => {
    await render(<Alerte>Téléphone ou mot de passe incorrect</Alerte>)

    expect(screen.getByRole('alert')).toHaveTextContent(/Téléphone ou mot de passe incorrect/)
  })

  it('EnTetePage : surtitre, titre annoncé comme titre, accroche', async () => {
    await render(
      <EnTetePage surtitre="Réserver" titre="Terrains" accroche="Choisis ton terrain." />,
    )

    expect(screen.getByText('Réserver')).toBeOnTheScreen()
    expect(screen.getByRole('header', { name: 'Terrains' })).toBeOnTheScreen()
    expect(screen.getByText('Choisis ton terrain.')).toBeOnTheScreen()
  })

  it('Chargement : un texte accompagne l’animation', async () => {
    await render(<Chargement />)

    expect(screen.getByText('Chargement…')).toBeOnTheScreen()
  })
})
