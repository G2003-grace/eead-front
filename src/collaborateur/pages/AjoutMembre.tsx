import { useState } from 'react'
import { CheckCircle2, Lock } from 'lucide-react'
import { ajouterMembreCollab } from '../../lib/membres'
import MembreForm from '../../components/MembreForm'

/**
 * Ajout d'un membre par un collaborateur autorisé (permission « Membres → ajouter »).
 * Le collaborateur ne voit jamais la base : après l'enregistrement, seule une confirmation s'affiche.
 */
export default function AjoutMembre() {
  const [cle, setCle] = useState(0) // remet le formulaire à zéro
  const [enregistre, setEnregistre] = useState('')

  return (
    <div className="cb-page">
      <h1>Ajouter un membre</h1>
      <p className="cb-sub"><Lock size={13} aria-hidden="true" /> La base des membres est consultée uniquement par le pasteur. Vous pouvez ajouter un membre, mais pas voir la liste.</p>

      {enregistre ? (
        <div className="cb-card membre-confirmation" role="status">
          <CheckCircle2 size={28} aria-hidden="true" />
          <div>
            <b>Membre enregistré : {enregistre}.</b>
            <p className="cb-sub">Les informations ont été transmises au pasteur.</p>
          </div>
          <button className="cb-btn" onClick={() => { setEnregistre(''); setCle((k) => k + 1) }}>Ajouter un autre membre</button>
        </div>
      ) : (
        <div className="cb-card">
          <MembreForm key={cle} variante="collab" texteBouton="Enregistrer le membre"
            onSubmit={async (v) => {
              const r = await ajouterMembreCollab(v)
              if (r.ok) setEnregistre(v.nom_prenoms)
              return r
            }}
            onAnnuler={() => setCle((k) => k + 1)} />
        </div>
      )}
    </div>
  )
}
