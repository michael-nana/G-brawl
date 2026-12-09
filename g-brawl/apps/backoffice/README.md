# Back-office web G-Brawl

Application web autonome, indépendante d’Expo et du workspace mobile.

Depuis la racine du dépôt, lance `npm run dev`. Le serveur ouvre le back-office dans le navigateur à l’adresse `http://localhost:4173` et n’affiche aucun QR code.

Lance aussi l’API dans un second terminal avec `npm run dev:api`. La page de connexion utilise `http://localhost:3001` par défaut; l’adresse peut être modifiée dans le formulaire.

Le compte connecté doit avoir le rôle `ADMIN`. Le back-office permet de gérer le catalogue des bonus, créer/modifier/désactiver les avatars, importer des mots et parcourir le journal d’audit. Les images des avatars acceptent les formats PNG, JPEG et WebP jusqu’à 5 Mo; elles sont conservées dans `apps/api/uploads/avatars` par défaut.

Pour un déploiement, configure `UPLOADS_DIR` vers un disque persistant. Le dossier local est ignoré par Git et ne remplace pas un stockage persistant fourni par l’hébergeur.
