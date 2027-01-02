import { Link } from 'react-router-dom'
import logo from './logo-teamslot.svg'

/** Le logo de l'équipe : un terrain dont les lignes dessinent un T, et le nom. Fichier d'origine, non retouché. */
export default function Logo({ gerant = false }: { gerant?: boolean }) {
  return (
    <Link to="/" className="inline-flex min-h-11 shrink-0 items-center gap-2.5">
      <img src={logo} alt="TeamSlot" width={1052} height={200} className="h-7 w-auto sm:h-8" />
      {gerant && <span className="border border-citron px-1.5 py-0.5 text-xs font-semibold tracking-widest text-citron uppercase">Gérant</span>}
    </Link>
  )
}
