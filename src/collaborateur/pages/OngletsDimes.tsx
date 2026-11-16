export type Onglet = 'saisie' | 'mensuel' | 'annuel'
const LISTE: { id: Onglet; label: string }[] = [{ id: 'saisie', label: 'Saisie rapide' }, { id: 'mensuel', label: 'Registre mensuel' }, { id: 'annuel', label: 'Registre annuel' }]

export default function OngletsDimes({ actif, onChange }: { actif: Onglet; onChange: (o: Onglet) => void }) {
  return (
    <div className="cb-tabs" role="tablist" aria-label="Section des dîmes">
      {LISTE.map((o) => <button key={o.id} role="tab" aria-selected={actif === o.id} className={actif === o.id ? 'on' : ''} onClick={() => onChange(o.id)}>{o.label}</button>)}
    </div>
  )
}
