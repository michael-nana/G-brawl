# G-Brawl - Note d'architecture (ADR)

Refonte de Word Brawl. La logique de jeu historique est conservée, l'architecture est reconstruite sur le modèle de l'ADR ServiceHub.

## 1. Contexte

G-Brawl est un jeu de mots à deux joueurs : chaque joueur choisit un mot secret et doit découvrir celui de son adversaire avant que l'autre ne trouve le sien. Deux modes : **Solo** (contre un bot) et **Multijoueur en ligne** (salle privée avec code), avec profils, avatars, points, power-ups et grades.

G-Brawl est une refonte de Word Brawl (React Native, Expo Router, Firebase, TypeScript). Les règles de jeu ne changent pas ; ce qui change, c'est l'architecture : la logique de jeu passe côté serveur, dans un backend modulaire, au lieu d'être répartie entre le client et Firebase.

Ce document fixe les décisions d'architecture et de logique métier. Le projet privilégie un MVP propre, documenté et cohérent plutôt qu'un périmètre trop large.

**Pourquoi refaire l'architecture ?** Dans un jeu où le mot adverse doit rester secret, la vérité du jeu (mots secrets, tours, points) ne peut pas vivre sur le client. Un backend qui fait autorité règle trois problèmes : triche impossible côté client, timer de 30 s fiable, et logique du bot et des points testable sans interface.

## 2. Choix de la stack

| Couche            | Choix                                             | Justification |
| ---               | ---                                               | --- |
| Client mobile     | React Native + Expo Router + TypeScript           | Conservé de Word Brawl : pas de réécriture de 
l'interface, navigation par fichiers déjà maîtrisée. |
| Backend           | NestJS                                            | Modules, DI, guards, décorateurs et gateways 
WebSocket natives, adaptées à un monolithe 
modulaire. |
| Temps réel        | WebSocket via Socket.IO (`@nestjs/websockets`)    | Remplace la synchronisation Firebase : salles par 
partie, événements typés, reconnexion gérée. |
| ORM               | Prisma                                            | Schéma type-safe, migrations versionnées,
transactions pour les points. |
| Base de données   | PostgreSQL                                        | Base relationnelle robuste, adaptée aux relations
 User / Game / Move / PointTransaction. |
| Auth              | JWT + Passport + bcrypt                           | Tokens stateless, hash centralisé dans 
`UsersService`, même JWT pour REST et 
WebSocket. |
| Validation        | class-validator                                   | DTO explicites, `ValidationPipe` global (whitelist +
 rejet des champs non déclarés), également appliqué aux messages WebSocket. |
| Types partagés    | Package `shared` (monorepo)                       | Mêmes types d'événements et de DTO entre client et
 serveur, sans duplication. |
| Infrastructure    | Docker Compose                                    | Environnement local reproductible (API + 
PostgreSQL). |
| Documentation API | Swagger/OpenAPI + tableau des événements WebSocket| Swagger sur `/docs` avec Bearer Auth ; les 
événements temps réel sont documentés en section 7. |

**Décision : Firebase est retiré.** Justification : avec Firebase, le mot secret de chaque joueur doit être lisible par le client ou protégé par des règles de sécurité complexes. Avec un serveur qui fait autorité, le mot adverse n'est jamais envoyé au client avant la fin de la partie. Le coût est un backend à héberger, accepté pour la fiabilité du jeu.

## 3. Organisation du projet - Monolithe modulaire

Décision : monolithe modulaire plutôt que microservices. Justification : pour un MVP, des microservices ajouteraient du coût de coordination sans bénéfice immédiat. Le découpage en modules NestJS conserve des frontières métier claires (jeu, bot, points, profils) et garde une extraction future possible.

Structure du dépôt :

```text
g-brawl/
  apps/
    api/        (NestJS)
    mobile/     (React Native + Expo Router)
  packages/
    shared/     (types, DTO, noms d'événements, constantes de jeu)
  docker-compose.yml
```

Structure du backend :

```text
apps/api/src/
  common/
    decorators/
      current-user.decorator.ts
      roles.decorator.ts
      public.decorator.ts
    filters/
      http-exception.filter.ts
      ws-exception.filter.ts
    guards/
      jwt-auth.guard.ts
      roles.guard.ts
      ws-jwt.guard.ts
    types/
      authenticated-user.type.ts
  modules/
    audit/
    auth/
      dto/
      strategies/
    avatars/
    bot/
    dictionary/
    game-engine/
    games/
      dto/
      games.gateway.ts
      turn-timer/
    leaderboard/
    points/
    power-ups/
      dto/
    prisma/
    profiles/
      dto/
    users/
      dto/
  app.module.ts
  main.ts
```

Chaque module métier suit la convention :

- `*.module.ts` assemble le module.
- `*.controller.ts` expose l'API HTTP (REST).
- `*.gateway.ts` expose les événements temps réel (uniquement `games`).
- `*.service.ts` porte la logique applicative et les appels Prisma.
- `dto/` contient les contrats d'entrée.
- `*.spec.ts` couvre au minimum le wiring, puis les tests métier.

Structure du client mobile (Expo Router) :

```text
apps/mobile/
  app/
    (auth)/login.tsx, register.tsx
    (tabs)/index.tsx (accueil), profile.tsx, leaderboard.tsx
    game/solo.tsx
    game/lobby.tsx
    game/[gameId].tsx
  src/
    api/        (client REST)
    realtime/   (client Socket.IO, reconnexion)
    store/      (état de partie, profil)
    components/
```

Le client n'embarque aucune règle de jeu décisive : il affiche l'état reçu du serveur et envoie des intentions (demander une lettre, tenter le mot, acheter un power-up).

## 4. Modules

| Module            | Rôle |
| ---               | --- |
| PrismaModule      | Fournit `PrismaService` et la connexion à PostgreSQL. |
| UsersModule       | Gestion interne des utilisateurs, recherche par email/id/pseudo, hash du mot de passe encapsulé à la 
création. |
| AuthModule        | Register, login, génération JWT, strategy Passport, validation du JWT au handshake WebSocket. |
| ProfilesModule    | Pseudonyme et avatar du joueur, lecture publique d'un profil (champs exposés limités). |
| AvatarsModule     | Catalogue des 24 avatars répartis en 4 catégories (Humains, Fantasy, Combat, Animaux), lecture publique,
 écriture réservée ADMIN. |
| DictionaryModule  | Normalisation des mots (majuscules, accents retirés), validation d'un mot secret, liste de mots du bot, 
fréquences de lettres du français. |
| GameEngineModule  | Règles pures du jeu : demande de lettre, tentative de mot, fin de partie. Aucune dépendance à Prisma ni
 au réseau. |
| GamesModule       | Création de partie, salle privée et code, rejoindre, orchestration des tours, gateway WebSocket, 
historique des actions. |
| BotModule         | Choix du mot du bot et stratégie de jeu à partir des seules informations publiques. |
| PointsModule      | Journal des points (gains et dépenses), solde, points cumulés, calcul du grade. |
| PowerUpsModule    | Catalogue des power-ups, achat et application, coûts dérivés du catalogue. |
| LeaderboardModule | Classement par points cumulés. |
| AuditModule       | Service interne de journalisation, sans contrôleur public. |
| common/           | Guards, décorateurs, filtres et types partagés. |

## 5. Modèle du domaine

Le schéma Prisma est la source de vérité : `apps/api/prisma/schema.prisma`.

Entités principales :

- `User` (compte, rôle, pseudonyme, avatar, `balance`, `lifetimePoints`)
- `Avatar`
- `Game` (mode, statut, joueur courant, échéance du tour, code de salle)
- `GamePlayer` (joueur d'une partie, mot secret, ordre de jeu, résultat)
- `Move` (historique des actions d'une partie)
- `PowerUpCatalog`
- `PowerUpUse`
- `PointTransaction`
- `AuditLog`

Relations clés :

```text
User         1--N GamePlayer
Game         1--N GamePlayer   (2 par partie ; en Solo, le second est le bot)
Game         1--N Move
GamePlayer   1--N Move
Game         1--N PowerUpUse
PowerUpCatalog 1--N PowerUpUse
User         1--N PointTransaction
Game         1--N PointTransaction (optionnel : gain lié à une partie)
Avatar       1--N User
User         1--N AuditLog
```

Décisions de modélisation :

- **Le bot n'est pas un `User`.** Dans `GamePlayer`, `userId` est nul et `isBot = true` pour le bot. Cela évite un faux compte et garde le leaderboard propre.
- **`Move` est un historique en ajout seul** : joueur, type (`LETTER_REQUEST`, `WORD_GUESS`, `TIMEOUT`, `POWER_UP`), lettre ou mot tenté, résultat, positions révélées, horodatage. Il alimente l'historique partagé de la partie et sert de base au bot.
- **Deux compteurs de points distincts** : `balance` (points dépensables) et `lifetimePoints` (points cumulés à vie, jamais diminués). Le grade se calcule sur `lifetimePoints`. Sans cette séparation, acheter un power-up ferait perdre un grade, ce qui contredirait la progression voulue.
- **`PointTransaction` est un journal en ajout seul** (montant signé, raison, partie liée). `balance` et `lifetimePoints` en sont des dénormalisations mises à jour dans la même transaction Prisma ; le journal permet de les recalculer en cas de doute.
- Le **grade n'est pas stocké** : il est dérivé de `lifetimePoints` (section 9).
- Les relations `GamePlayer -> User` et `GamePlayer -> Game` utilisent `onDelete: Restrict` : l'historique d'une partie ne doit jamais devenir orphelin.
- Le **mot secret** vit dans `GamePlayer.secretWord`. Il est exclu par défaut de toute sélection Prisma (voir section 10).

## 6. Gestion des rôles

Rôles :

- `PLAYER`
- `ADMIN`

Principe : le contrôle d'accès existe côté serveur, pas seulement côté interface. Il s'applique aux routes REST et aux événements WebSocket.

| Action                                      | Non connecté              | PLAYER                                      |ADMIN|
| ---                                         | ---                       | ---                                         | --- |
| Créer un compte                             | Oui (rôle forcé à PLAYER) | -                                           | -   |
| Se connecter                                | Oui                       | Oui                                         | Oui |
| Voir le catalogue d'avatars et de power-ups | Oui                       | Oui                                         | Oui |
| Modifier son profil (pseudo, avatar)        | Non                       | Oui (le sien)                               | Oui 
(le sien) |
| Voir le profil public d'un joueur           | Non                       | Oui                                         | Oui |
| Lancer une partie Solo                      | Non                       | Oui                                         | Oui |
| Créer / rejoindre une salle multijoueur     | Non                       | Oui                                         | Oui |
| Jouer un coup                               | Non                       | Oui (partie dont il est joueur, à son tour) | Non |
| Acheter un power-up                         | Non                       | Oui (pendant son tour)                      | Non |
| Voir le classement                          | Non                       | Oui                                         | Oui |
| Modifier avatars / power-ups                | Non                       | Non                                         | Oui |
| Consulter le journal d'audit                | Non                       | Non                                         | Oui |

Décision explicite : il n'y a pas de champ `role` dans `RegisterDto`. Tout compte créé via `/auth/register` est `PLAYER`. Un compte ADMIN n'est créé que par seed ou par une procédure interne hors API publique, pour éviter l'auto-attribution de droits d'administration.

Décision explicite : un ADMIN ne joue pas de coup à la place d'un joueur et ne peut pas lire le mot secret d'une partie en cours. L'administration porte sur les catalogues et l'audit, pas sur les parties.

Décision : `JwtAuthGuard` est déclaré **globalement** dès le départ, avec un décorateur `@Public()` pour les rares routes ouvertes (register, login, catalogues). Cela évite le point faible relevé sur ServiceHub, où l'application des guards était hétérogène. Côté WebSocket, `WsJwtGuard` vérifie le token au handshake et à chaque événement.

## 7. Logique de jeu

### 7.1 Règles conservées de Word Brawl

- Chaque joueur choisit un mot secret.
- À son tour, un joueur peut **demander une lettre** ou **tenter le mot complet**.
- Si la lettre demandée est dans le mot adverse, **toutes ses positions sont révélées** et le joueur **continue à jouer**. Sinon, le tour passe à l'adversaire.
- Une **tentative de mot incorrecte entraîne une défaite immédiate**. Une tentative correcte entraîne la victoire.
- Chaque tour dure **30 secondes**. À l'expiration, le tour passe automatiquement à l'adversaire.
- Exemple : mot adverse `ROBOT`, lettre demandée `O` : le serveur répond `_ O _ O _`.

### 7.2 Machine à états - Game

Statuts :

```text
WAITING -> SETUP -> IN_PROGRESS -> FINISHED
WAITING -> CANCELLED
SETUP -> CANCELLED
IN_PROGRESS -> ABANDONED
```

- `WAITING` : salle créée, en attente du second joueur (Multijoueur uniquement). Une partie Solo passe directement à `SETUP`.
- `SETUP` : les deux joueurs choisissent leur mot secret. La partie démarre quand les deux mots sont validés.
- `IN_PROGRESS` : les tours s'enchaînent.
- `FINISHED` : un mot a été trouvé, ou une tentative incorrecte a eu lieu. Le motif est enregistré (`WORD_GUESSED`, `WRONG_GUESS`).
- `ABANDONED` : un joueur quitte ou se déconnecte au-delà du délai de grâce (voir 7.5).
- `CANCELLED` : salle fermée avant le début.

Transitions interdites :

- toute transition depuis `FINISHED`, `ABANDONED` ou `CANCELLED` ;
- `WAITING -> IN_PROGRESS` ou `SETUP -> IN_PROGRESS` sans deux mots secrets validés ;
- tout coup joué hors de `IN_PROGRESS`.

La logique est isolée dans `GameEngine` (module `game-engine`) : fonctions pures qui prennent l'état de la partie et une action, et retournent le nouvel état, les positions révélées et les événements à émettre. Elle est testable sans HTTP, sans WebSocket et sans Prisma. `GamesService` charge l'état, appelle `GameEngine`, puis persiste le résultat dans une transaction.

### 7.3 Règles de validation des coups

- Seul le **joueur courant** peut jouer ; sinon la demande est rejetée (403).
- Une lettre **déjà demandée** dans cette partie est rejetée (409) : elle ne coûte pas le tour et ne rapporte rien. Le client grise les lettres déjà jouées.
- La comparaison est **insensible à la casse et aux accents** : `É` et `E` sont la même lettre. Le mot est stocké normalisé (majuscules, sans accents).
- Un mot secret est valide s'il ne contient que des lettres A-Z après normalisation, avec une longueur comprise entre 4 et 20 caractères . Le contrôle contre une liste de mots est optionnel en Multijoueur et obligatoire pour le choix du bot.
- Un coup est accepté seulement si l'échéance du tour (`turnDeadline`) n'est pas dépassée, mesurée avec l'horloge serveur.

### 7.4 Timer de 30 secondes

- À chaque début de tour, le serveur enregistre `turnDeadline = now + 30 s` dans `Game`.
- Un `TurnTimerService` programme l'expiration. À l'échéance, il enregistre un `Move` de type `TIMEOUT`, passe le tour à l'adversaire et diffuse l'événement.
- Un tour qui continue après une lettre trouvée **redémarre** le compteur de 30 s.
- Au redémarrage du serveur, les parties `IN_PROGRESS` sont rechargées et leurs échéances reprogrammées à partir de `turnDeadline`, pour ne perdre aucun timer.
- Le client affiche un compte à rebours calculé à partir de `turnDeadline` et d'un décalage d'horloge fourni par le serveur ; il ne décide jamais de l'expiration.

### 7.5 Déconnexion et abandon

- Un joueur déconnecté a un **délai de grâce** pour se reconnecter et retrouver l'état complet de la partie (rejoue de l'historique).
- Pendant ce délai, le timer continue : les tours manqués sont des `TIMEOUT` normaux.
- Après **3 timeouts consécutifs** du même joueur, la partie passe en `ABANDONED` et l'adversaire est déclaré vainqueur. Le seuil de 3 est une décision nouvelle, à valider : Word Brawl se contentait de passer le tour.

### 7.6 Salles privées et codes

- Le code de partie fait 6 caractères, tirés avec un générateur cryptographique dans un alphabet sans caractères ambigus (sans `0/O`, `1/I`).
- Une salle `WAITING` expire après 15 minutes sans second joueur (passage en `CANCELLED`).
- Rejoindre une salle pleine, expirée ou déjà commencée est refusé (409).
- Un joueur ne peut pas rejoindre sa propre salle avec un second compte depuis la même session.

### 7.7 Mode Solo et bot

Le bot est un joueur serveur qui **n'utilise que les informations publiques**, comme un humain : lettres déjà demandées, motifs révélés, historique. Il ne lit jamais le mot secret du joueur.

Stratégie du `BotService` :

1. Choisir son mot dans la liste du `DictionaryModule`, avec une longueur dans les bornes autorisées.
2. Filtrer le dictionnaire pour ne garder que les mots compatibles avec le motif révélé et les lettres exclues.
3. Demander la lettre dont la fréquence est la plus élevée parmi les candidats restants ; en l'absence d'information, suivre l'ordre de fréquence du français (E, A, S, N, R, I, O...).
4. Tenter le mot complet **uniquement lorsqu'il ne reste qu'un candidat**, ou au-dessus d'un seuil de confiance configurable, car une erreur est une défaite immédiate.

Le bot joue après un court délai simulé (quelques centaines de millisecondes à 2 s) pour garder un rythme lisible. Le temps de réflexion du bot ne dépasse jamais 30 s.

### 7.8 Événements WebSocket

Namespace `/game`. Authentification par JWT au handshake. Un joueur rejoint la salle `game:{gameId}`.

| Événement | Sens | Rôle |
| --- | --- | --- |
| `game:create` | client -> serveur | Crée une partie (Solo ou Multijoueur) et retourne le code de salle. |
| `game:join` | client -> serveur | Rejoint une salle par code. |
| `game:setSecret` | client -> serveur | Soumet son mot secret (validé et normalisé côté serveur). |
| `game:requestLetter` | client -> serveur | Demande une lettre. |
| `game:guessWord` | client -> serveur | Tente le mot complet. |
| `game:usePowerUp` | client -> serveur | Achète et applique un power-up. |
| `game:state` | serveur -> client | État public complet (motifs, lettres jouées, joueur courant, échéance, historique). Envoyé à la connexion et à la reconnexion. |
| `game:move` | serveur -> salle | Un coup a été joué (résultat, positions révélées). |
| `game:turnChanged` | serveur -> salle | Nouveau joueur courant et nouvelle échéance. |
| `game:finished` | serveur -> salle | Fin de partie : vainqueur, motif, **révélation des deux mots**, points gagnés. |
| `game:error` | serveur -> client | Erreur métier au format uniforme. |

Le serveur n'envoie jamais le mot secret d'un joueur à son adversaire avant `game:finished`. Les profils (pseudo, avatar) sont inclus dans `game:state`, ce qui remplace la synchronisation Firebase.

### 7.9 Endpoints REST principaux

- `POST /auth/register`, `POST /auth/login`
- `GET /me`, `PATCH /me/profile` (pseudo, avatar)
- `GET /avatars`, `GET /power-ups`
- `GET /games/:id` (état public, réservé aux participants), `GET /games/:id/moves`
- `GET /me/games` (historique des parties)
- `GET /leaderboard`

Les coups de jeu passent par WebSocket ; REST sert aux données hors partie et à la reprise d'état.

## 8. Points, power-ups et grades

### 8.1 Gains de points

| Événement | Points |
| --- | --- |
| Chaque occurrence d'une lettre trouvée | +1 |
| Victoire contre le bot | +10 |
| Victoire en multijoueur | +20 |

Règles :

- Les gains sont calculés **côté serveur**, par le `GameEngine` au moment du coup, jamais fournis par le client.
- « +1 par occurrence » se compte sur le nombre de positions révélées : trouver `O` dans `ROBOT` rapporte +2.
- Un coup rejeté (lettre déjà jouée) ne rapporte rien.
- Un gain de victoire n'est versé qu'une fois par partie, à la transition vers `FINISHED` (contrôle d'idempotence).
- Une partie `ABANDONED` donne la victoire à l'adversaire restant ; le gain est identique.

### 8.2 Power-ups

Le coût est toujours dérivé de `PowerUpCatalog`, jamais transmis par le client.

| Power-up | Coût | Effet | Modes |
| --- | --- | --- | --- |
| Lettre aléatoire | 10 | Révèle une lettre non encore découverte du mot adverse. | Solo, Multi |
| Révélation d'une position | 5 | Affiche une position cachée au hasard. | Solo, Multi |
| Première lettre | 12 | Révèle la première lettre du mot adverse. | Solo, Multi |
| Passer le tour du bot | 15 | Annule le prochain tour du bot. | Solo uniquement |

Décisions :

- Un power-up s'utilise **uniquement pendant son propre tour** et dans une partie `IN_PROGRESS`.
- Utiliser un power-up **ne consomme pas le tour** : le joueur continue à jouer et le timer n'est pas réinitialisé.
- L'achat est une **transaction atomique** : vérification du solde, écriture d'une `PointTransaction` négative, décrément de `balance`, création de `PowerUpUse`. Un solde insuffisant est rejeté (402 ou 409, à trancher) sans effet de bord.
- Les points dépensés **n'affectent pas `lifetimePoints`**, donc jamais le grade.
- « Passer le tour du bot » est refusé en Multijoueur ; l'effet s'applique une seule fois, au prochain tour du bot.
- Le résultat d'un power-up (lettre ou position) est choisi **côté serveur** avec un tirage non prédictible par le client.
- Un power-up révélant des lettres compte comme un coup dans l'historique (`Move` de type `POWER_UP`) mais ne rapporte pas de points de lettres, pour éviter de gagner des points en les dépensant (hypothèse à valider).

### 8.3 Grades

Le grade est dérivé de `lifetimePoints` par une fonction pure, testée aux bornes.

| Grade | Points cumulés |
| --- | --- |
| Bronze | 0 à 199 |
| Argent | 200 à 499 |
| Or | 500 à 999 |
| Platine | 1000 à 1999 |
| Diamant | 2000 et plus |

Le grade et le solde sont exposés dans le profil et dans `game:state` pour l'affichage en partie.

### 8.4 Profils et avatars

- Un profil comprend un **pseudonyme** (3 à 20 caractères, unique, insensible à la casse) et un **avatar**.
- Le catalogue contient **24 avatars** en 4 catégories : Humains, Fantasy, Combat, Animaux (6 par catégorie à titre indicatif).
- Le client ne peut choisir qu'un avatar existant au catalogue (validation par identifiant).
- Le profil public expose pseudo, avatar, grade ; jamais l'email, le solde ni le hash du mot de passe.

## 9. Sécurité

Décisions :

- mots de passe hashés avec bcrypt (12 rounds), hash encapsulé dans `UsersService.create()` ;
- JWT signé côté serveur, secret obligatoire (`JWT_SECRET`) : le bootstrap échoue explicitement si la variable est absente, pas de valeur de secours en dur ;
- `JwtAuthGuard` global avec `@Public()`, `RolesGuard` pour les rôles ; `WsJwtGuard` pour les événements temps réel ;
- **le mot secret ne sort jamais du serveur avant la fin de partie** : exclu par défaut des sélections Prisma, jamais inclus dans `game:state`, jamais écrit dans les logs ni dans l'audit ;
- **le serveur fait autorité** : tours, validité des coups, résultat des lettres, points et coûts sont calculés côté serveur ; le client ne fournit que des intentions ;
- vérification de l'appartenance : un utilisateur ne peut lire ou jouer que les parties dont il est participant ;
- validation globale via `ValidationPipe` avec `whitelist: true` et `forbidNonWhitelisted: true`, y compris sur les messages WebSocket ;
- limitation de débit sur `/auth/login` et sur les événements de jeu (anti-spam et anti-brute force des lettres) ;
- création de partie limitée par joueur (une partie `IN_PROGRESS` à la fois, nombre de salles `WAITING` plafonné) ;
- filtre global pour un format d'erreur uniforme (HTTP et WebSocket) ;
- pas de secret réel dans Git ; `.env.example` versionné, `.env` ignoré.

## 10. Performance

Décisions actuelles :

- index Prisma sur les champs de filtrage importants : `Game.status`, `Game.roomCode` (unique), `Game.turnDeadline`, `Move.gameId`, `GamePlayer.userId`, `PointTransaction.userId`, `User.lifetimePoints` (classement) ;
- état de partie chargé en une requête avec les relations nécessaires, puis mis à jour dans une transaction courte ;
- `userSelect` et `publicPlayerSelect` explicites pour n'exposer ni le hash du mot de passe ni le mot secret ;
- classement basé sur un index et une pagination, pas sur un recalcul de tous les journaux ;
- messages WebSocket de petite taille : `game:move` n'envoie que le delta, `game:state` seulement à la connexion et à la reconnexion ;
- timers en mémoire dans une instance unique pour le MVP, reprogrammés depuis `turnDeadline` au démarrage.

Évolution possible : adaptateur Redis pour Socket.IO et timers distribués afin de répartir la charge sur plusieurs instances.

## 11. Tests

Priorité aux règles critiques, testables sans réseau grâce à l'isolation de `GameEngine` :

- `GameEngine` : lettre présente (révélation de toutes les positions, tour conservé), lettre absente (changement de tour), mot correct, mot incorrect (défaite), lettre déjà jouée, accents et casse ;
- machine à états `Game` : toutes les transitions valides et interdites ;
- points : gains par occurrence, victoire Solo et Multi, idempotence du gain de victoire ;
- power-ups : coût, solde insuffisant, usage hors tour, « passer le tour du bot » refusé en Multi, atomicité de l'achat ;
- grades : bornes (0, 199, 200, 499, 500, 999, 1000, 1999, 2000) ;
- timer : expiration, redémarrage après lettre trouvée, reprise après redémarrage serveur ;
- bot : ne tente un mot que s'il reste un candidat, n'utilise jamais le mot secret ;
- sécurité : le mot adverse n'apparaît dans aucune réponse REST ni événement avant `game:finished` ;
- tests de wiring des modules et test d'intégration d'une partie complète Solo.

À faire dès le départ : build NestJS valide et compilation TypeScript valide sur `api`, `mobile` et `shared`.

## 12. Documentation

Swagger/OpenAPI actif sur `/docs`, avec authentification Bearer déclarée, pour la partie REST. Les événements WebSocket sont documentés dans la section 7.8 et leurs types sont exportés depuis `packages/shared`, ce qui sert de contrat unique entre client et serveur.

## 13. Limites connues

- Pas de matchmaking aléatoire : seule la salle privée avec code est prévue.
- Pas de chat ni d'émotes entre joueurs.
- Pas de dictionnaire exhaustif pour valider les mots secrets des joueurs en Multijoueur (contrôle de forme uniquement) ; un mot inventé est donc possible.
- Anti-triche limité : deux comptes complices peuvent s'échanger des victoires multijoueur pour gagner +20 points ; non traité dans le MVP.
- Pas de reconnexion garantie en cas de redémarrage du serveur pendant une partie (les timers sont reprogrammés, mais les connexions doivent se rétablir).
- Timers en mémoire sur une seule instance : pas de montée en charge horizontale sans Redis.
- Pas d'achat de points ni de monnaie réelle : les points ne s'obtiennent qu'en jouant.
- Pas de consultation admin du journal d'audit via un endpoint dans la première version.
- Pas de migration automatique des comptes et points de Word Brawl (Firebase) vers G-Brawl.
- Pas de notifications push (tour à jouer, invitation).

## 14. Hypothèses à valider

Ces points prolongent la logique de Word Brawl sans qu'elle les précise ; ils sont à confirmer avant implémentation :

1. Longueur d'un mot secret : 4 à 12 lettres.
2. Un power-up ne consomme pas le tour.
3. Les power-ups de révélation ne rapportent pas de points de lettres.
4. `balance` (dépensable) et `lifetimePoints` (grade) sont séparés.
5. Une lettre déjà demandée est rejetée sans pénalité.
6. Après 3 timeouts consécutifs, la partie est abandonnée.
7. Les 3 power-ups de révélation sont utilisables en Solo et en Multijoueur.
8. Le bot n'est pas un compte utilisateur et n'apparaît pas au classement.

## 15. Roadmap

1. Initialiser le monorepo (`api`, `mobile`, `shared`), Docker Compose, Prisma et le schéma de base.
2. Auth, utilisateurs, profils et catalogue d'avatars (24 avatars).
3. `GameEngine` pur avec ses tests (lettres, mot, fin de partie) : coeur du jeu.
4. Mode Solo : `GamesService`, `BotService`, `DictionaryModule`, historique des coups.
5. Points, grades et power-ups avec transactions atomiques.
6. Gateway WebSocket, salles privées avec code, timer de 30 s et reprise après reconnexion.
7. Mode Multijoueur de bout en bout, abandon et déconnexion.
8. Client React Native : écrans Solo, lobby, partie, profil, classement.
9. Classement, limitation de débit et endpoint d'audit réservé ADMIN.
10. Finaliser les tests critiques (moteur, points, power-ups, timer, fuite du mot secret).
11. Seed de démonstration (joueurs, parties terminées, grades variés).
12. README de livraison avec captures d'écran et vidéo de démonstration.
