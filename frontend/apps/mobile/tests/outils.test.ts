import { dateIso, formaterSaisieDate } from '../src/dateNaissance'
import { chercherPays, composerNumero, numeroValide, PAYS, PAYS_PAR_DEFAUT } from '../src/pays'

describe('date de naissance', () => {
  const aujourdhui = new Date('2026-12-17T10:00:00Z')

  it('JJ/MM/AAAA → AAAA-MM-JJ', () => {
    expect(dateIso('17/04/2001', aujourdhui)).toBe('2001-04-17')
  })

  it.each(['31/02/2001', '17/04/1899', '18/12/2026', '2001-04-17', '1/4/2001'])(
    'refuse %s',
    (saisie) => {
      expect(dateIso(saisie, aujourdhui)).toBeNull()
    },
  )

  it('ajoute les « / » pendant la frappe', () => {
    expect(formaterSaisieDate('17042001')).toBe('17/04/2001')
    expect(formaterSaisieDate('170')).toBe('17/0')
  })
})

describe('pays et téléphone', () => {
  it('le Maroc est le premier pays, par défaut', () => {
    expect(PAYS[0].code).toBe('MA')
    expect(PAYS_PAR_DEFAUT.indicatif).toBe('212')
    expect(PAYS_PAR_DEFAUT.drapeau).toBe('🇲🇦')
  })

  it('compose le numéro international et le valide', () => {
    const numero = composerNumero(PAYS_PAR_DEFAUT, '06 12 34 56 78')
    expect(numero).toBe('+212612345678')
    expect(numeroValide(PAYS_PAR_DEFAUT, numero)).toBe(true)
    expect(numeroValide(PAYS_PAR_DEFAUT, '+21261234')).toBe(false)
  })

  it('cherche un pays par indicatif ou par code', () => {
    expect(chercherPays('+212').map((p) => p.code)).toContain('MA')
    expect(chercherPays('fr').map((p) => p.code)).toContain('FR')
  })
})
