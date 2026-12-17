// Faux coffre utilisé automatiquement par Jest à la place d'expo-secure-store (dossier __mocks__ à côté de
// node_modules) : une Map en mémoire, et l'option d'accès est vérifiée.
export const coffre = new Map<string, string>()
export const optionsVues: unknown[] = []

export const WHEN_UNLOCKED_THIS_DEVICE_ONLY = 'WHEN_UNLOCKED_THIS_DEVICE_ONLY'

export const setItemAsync = jest.fn(async (cle: string, valeur: string, options?: unknown) => {
  optionsVues.push(options)
  coffre.set(cle, valeur)
})

export const getItemAsync = jest.fn(async (cle: string) => coffre.get(cle) ?? null)

export const deleteItemAsync = jest.fn(async (cle: string) => {
  coffre.delete(cle)
})
