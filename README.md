# EEAD La Bénédiction — Gestion des dîmes, offrandes et dons (front)

Application web de l'EEAD Temple La Bénédiction d'Akassato : espace **Pasteur** (administration, rapports,
collaborateurs, journal) et espace **Collaborateur** (saisie des dîmes et offrandes, fidèles, profil).

- Front : React 19 + TypeScript + Vite (ce dépôt)
- Back-end : API Laravel 12 + Sanctum — dépôt séparé `EEAD` (https://github.com/AGBAHIDE/EEAD)
- Devise : FCFA (XOF)

## Fonctionnalités

- **Page d'accueil** publique (logo, photo de l'église, verset Malachie 3:10) puis connexion Pasteur / Collaborateur
- **Dîmes** (recherche par nom ou n° de carnet, reçus, clôture de caisse), **offrandes**, **fidèles** (n° de carnet libre)
- **Dépenses** : saisie avec justificatif facultatif (photo / PDF), catégories, export CSV ; modification avec motif, suppression réservée au pasteur
- **Tableau de bord** : bilan entrées − dépenses = solde, courbes entrées / dépenses, solde par mois, prévision du mois prochain ; mise à jour automatique
- **Rapports** : vue financière et « Dîmes par fidèle » (dimanche, mois, trimestre, semestre, année)
- **Collaborateurs** : permissions par module (voir / ajouter / modifier / annuler), mot de passe temporaire remplacé par le collaborateur à sa première connexion
- **Journal d'activité**, **paramètres** de l'église, **plages horaires** d'accès, **sauvegarde** téléchargeable
- Fenêtres de confirmation et sons propres à l'application, icônes Lucide, graphiques Recharts

## Lancer en local

1. Back-end (dossier `EEAD`) : première fois `installer.bat`, ensuite `php artisan serve` (voir `EEAD/INSTALLATION.md`).
2. Front :
   ```bash
   npm install
   npm run dev
   ```
3. Ouvrir http://localhost:5173

En développement, Vite redirige `/api` vers `http://127.0.0.1:8000` (`vite.config.ts`).
En production, définir `VITE_API_URL` (voir `.env.example`).

## Scripts

| Commande | Rôle |
|---|---|
| `npm run dev` | serveur de développement |
| `npm run build` | vérification TypeScript + build de production dans `dist/` |
| `npm run lint` | analyse Oxlint |

## Organisation

- `src/Accueil.tsx` : page d'accueil ; `src/Racine.tsx` : écran de connexion unique (Pasteur / Collaborateur)
- `src/App.tsx`, `src/pages/` : espace Pasteur
- `src/collaborateur/` : espace Collaborateur (permissions par module accordées par le pasteur)
- `src/lib/http.ts` : client de l'API (jeton Sanctum) ; `src/lib/api.ts`, `src/collaborateur/collabApi.ts` : accès aux données
