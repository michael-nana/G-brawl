# G-Brawl Back-office

Application d’administration React + TypeScript, servie et compilée par Vite. Depuis la racine : `npm run dev` démarre l’interface et `npm run dev:api` démarre l’API. Build : `npm run build --workspace=@g-brawl/backoffice`.

## Organisation

- `src/main.tsx` : entrée React et styles globaux.
- `src/react/App.tsx` : session, navigation, notifications et shell responsive.
- `src/react/api.ts` : client API, session et téléversement d’images.
- `src/react/pages/<page>Page/` : chaque écran a son composant TSX et sa feuille CSS dédiée : `Login/login.css`, `Dashboard/dashboard.css`, `Bonuses/bonuses.css`, `Avatars/avatars.css`, `Dictionary/dictionary.css`, `Audit/audit.css`.
- `src/styles/` : styles globaux de base, mise en page et composants partagés.
- `assets/` : illustrations du back-office.
