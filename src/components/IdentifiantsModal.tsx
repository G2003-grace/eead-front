import { useEffect, useState } from 'react'

interface Props {
  prenom: string
  nom: string
  email: string
  telephone?: string
  motDePasse: string
  nouveau: boolean // true : création du compte ; false : réinitialisation
  /** Résultat de l'envoi automatique des identifiants par email */
  emailEnvoye?: boolean
  emailErreur?: string | null
  onClose: () => void
}

/**
 * Affiche les identifiants d'un collaborateur après la création du compte ou une réinitialisation,
 * avec un message prêt à envoyer (copie, WhatsApp, email). Le mot de passe n'est affiché qu'une fois.
 */
export default function IdentifiantsModal({ prenom, nom, email, telephone, motDePasse, nouveau, emailEnvoye, emailErreur, onClose }: Props) {
  const [copie, setCopie] = useState('')
  const adresse = window.location.origin

  const message = `Bonjour ${prenom},

${nouveau ? "Votre compte collaborateur de l'application de gestion des dîmes et offrandes de l'EEAD La Bénédiction a été créé." : 'Votre mot de passe a été réinitialisé.'}

Adresse : ${adresse}
Espace : Collaborateur
Email : ${email}
Votre mot de passe est : ${motDePasse}

Ce mot de passe est temporaire : à votre première connexion, l'application vous demandera de choisir votre propre mot de passe. Ne le partagez avec personne.

Que Dieu vous bénisse.`

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])

  const copier = async (texte: string, quoi: string) => {
    try { await navigator.clipboard.writeText(texte); setCopie(`${quoi} copié.`) } catch { setCopie('Copie impossible : sélectionnez le texte et faites Ctrl+C.') }
  }

  // Numéro béninois : on garde les chiffres et on ajoute l'indicatif 229 si besoin
  const chiffres = (telephone ?? '').replace(/\D/g, '')
  const numero = chiffres ? (chiffres.startsWith('229') ? chiffres : `229${chiffres}`) : ''
  const whatsapp = `https://wa.me/${numero}?text=${encodeURIComponent(message)}`
  const mail = `mailto:${email}?subject=${encodeURIComponent('Vos identifiants EEAD La Bénédiction')}&body=${encodeURIComponent(message)}`

  return (
    <div className="overlay">
      <div className="modal identifiants" role="dialog" aria-modal="true" aria-label="Identifiants du collaborateur">
        <div className="mhead">
          <b>{nouveau ? 'Compte créé' : 'Mot de passe réinitialisé'} — {prenom} {nom}</b>
          <button type="button" className="x" aria-label="Fermer" onClick={onClose}>×</button>
        </div>

        {emailEnvoye
          ? <p className="ok" role="status">✓ Email envoyé à {email} avec ses identifiants. Vous pouvez aussi les transmettre par WhatsApp ci-dessous.</p>
          : <p className="err" role="alert">L'email n'a pas pu partir{emailErreur ? ` : ${emailErreur}` : '.'} Transmettez le mot de passe vous-même (WhatsApp ou copie).</p>}
        <p className="sub">Communiquez ces identifiants à {prenom}. <b>Le mot de passe ne sera plus affiché après la fermeture de cette fenêtre.</b></p>

        <dl className="ids">
          <dt>Email</dt><dd>{email}</dd>
          <dt>Mot de passe</dt>
          <dd><span className="mdp">{motDePasse}</span> <button type="button" className="ghost petit" onClick={() => void copier(motDePasse, 'Mot de passe')}>Copier</button></dd>
        </dl>

        <label className="champ">Message à envoyer
          <textarea readOnly value={message} rows={11} onFocus={(e) => e.target.select()} />
        </label>
        {copie && <p className="ok" role="status">{copie}</p>}

        <div className="actions envoi">
          <button type="button" className="btn" onClick={() => void copier(message, 'Message')}>Copier le message</button>
          <a className="btn whatsapp" href={whatsapp} target="_blank" rel="noreferrer">Envoyer par WhatsApp</a>
          <a className="ghost" href={mail}>Envoyer par email</a>
          <button type="button" className="ghost" onClick={onClose}>J'ai transmis, fermer</button>
        </div>
      </div>
    </div>
  )
}
