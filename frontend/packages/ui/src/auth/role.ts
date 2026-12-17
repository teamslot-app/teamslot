export function roleDuJeton(jeton: string | null): string | null {
  if (!jeton) return null
  const morceaux = jeton.split('.')
  if (morceaux.length !== 3) return null
  try {
    const base64 = morceaux[1].replace(/-/g, '+').replace(/_/g, '/')
    const complet = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
    const charge = JSON.parse(atob(complet)) as { role?: unknown }
    return typeof charge.role === 'string' ? charge.role : null
  } catch {
    return null
  }
}
