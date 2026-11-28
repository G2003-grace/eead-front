// En-tête visible uniquement à l'impression : logo et nom de l'église, répétés en haut de chaque feuille.
// Le conteneur parent devient un tableau à l'impression (voir styles.css) : le navigateur
// répète alors cet en-tête (table-header-group) sur toutes les pages imprimées.

export default function EnteteImpression({ page }: { page: string }) {
  const date = new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
  return (
    <div className="entete-impression" aria-hidden="true">
      <div className="ei-ligne">
        <img src="/logo.png" alt="" onError={(e) => { e.currentTarget.style.display = 'none' }} />
        <div className="ei-eglise">
          <b>Église Évangélique des Assemblées de Dieu</b>
          <span>Temple « La Bénédiction » d'Akassato</span>
        </div>
        <div className="ei-page">
          <b>{page}</b>
          <span>Imprimé le {date}</span>
        </div>
      </div>
    </div>
  )
}
