// G-Brawl - Schéma Prisma (source de vérité : apps/api/prisma/schema.prisma)
// Généré à partir de l'ADR (sections 5, 6, 7, 8, 10).

generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

// ─────────────────────────────────────────────
// Enums
// ─────────────────────────────────────────────

enum Role {
  PLAYER
  ADMIN
}

enum AvatarCategory {
  HUMANS
  FANTASY
  COMBAT
  ANIMALS
}

enum GameMode {
  SOLO
  MULTI
}

enum GameStatus {
  WAITING
  SETUP
  IN_PROGRESS
  FINISHED
  CANCELLED
  ABANDONED
}

// Motif de fin, renseigné uniquement quand status = FINISHED
enum GameEndReason {
  WORD_GUESSED
  WRONG_GUESS
}

enum PlayerResult {
  WON
  LOST
}

enum MoveType {
  LETTER_REQUEST
  WORD_GUESS
  TIMEOUT
  POWER_UP
}

enum MoveResult {
  HIT       // lettre présente
  MISS      // lettre absente
  CORRECT   // mot correct
  WRONG     // mot incorrect
  TIMEOUT   // tour expiré
  REVEALED  // révélation par power-up
}

enum PowerUpType {
  RANDOM_LETTER
  REVEAL_POSITION
  FIRST_LETTER
  SKIP_BOT_TURN
}

enum PointReason {
  LETTER_FOUND
  WIN_SOLO
  WIN_MULTI
  POWER_UP_PURCHASE
}

// ─────────────────────────────────────────────
// Utilisateurs, profils, avatars
// ─────────────────────────────────────────────

model Avatar {
  id        String         @id @default(uuid())
  name      String         @unique
  category  AvatarCategory
  imageUrl  String
  createdAt DateTime       @default(now())
  updatedAt DateTime       @updatedAt

  users User[]

  @@index([category])
}

model User {
  id             String   @id @default(uuid())
  email          String   @unique
  passwordHash   String
  role           Role     @default(PLAYER)

  // Pseudonyme affiché + version minuscule pour l'unicité insensible à la casse
  nickname       String
  nicknameLower  String   @unique

  avatarId       String?
  avatar         Avatar?  @relation(fields: [avatarId], references: [id], onDelete: SetNull)

  // Points dépensables (diminue à l'achat d'un power-up)
  balance        Int      @default(0)
  // Points cumulés à vie (jamais diminués) : le grade en est dérivé, il n'est pas stocké
  lifetimePoints Int      @default(0)

  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt

  gamePlayers       GamePlayer[]
  createdGames      Game[]             @relation("GameCreator")
  pointTransactions PointTransaction[]
  auditLogs         AuditLog[]

  @@index([lifetimePoints]) // classement
  @@index([avatarId])
}

// ─────────────────────────────────────────────
// Parties
// ─────────────────────────────────────────────

model Game {
  id        String     @id @default(uuid())
  mode      GameMode
  status    GameStatus @default(WAITING)
  endReason GameEndReason?

  // Code de salle à 6 caractères (nullable : généré pour Multi, optionnel en Solo)
  roomCode       String?   @unique
  roomExpiresAt  DateTime? // WAITING expire après 15 min sans second joueur

  createdById String
  createdBy   User   @relation("GameCreator", fields: [createdById], references: [id], onDelete: Restrict)

  // Tour en cours (GamePlayer courant) et échéance serveur (now + 30 s)
  currentPlayerId String?
  turnDeadline    DateTime?

  // Effet du power-up « Passer le tour du bot » (Solo uniquement, usage unique)
  skipBotNextTurn Boolean @default(false)

  startedAt  DateTime?
  finishedAt DateTime?
  createdAt  DateTime  @default(now())
  updatedAt  DateTime  @updatedAt

  players           GamePlayer[]
  moves             Move[]
  powerUpUses       PowerUpUse[]
  pointTransactions PointTransaction[]

  @@index([status])
  @@index([turnDeadline])
  @@index([createdById, status])
}

model GamePlayer {
  id       String  @id @default(uuid())
  gameId   String
  game     Game    @relation(fields: [gameId], references: [id], onDelete: Restrict)

  // Le bot n'est pas un User : userId nul et isBot = true
  userId   String?
  user     User?   @relation(fields: [userId], references: [id], onDelete: Restrict)
  isBot    Boolean @default(false)

  // Mot secret normalisé (A-Z, sans accents). Nul tant que non soumis.
  // ⚠ Ne jamais le sélectionner par défaut : configurer `omit: { gamePlayer: { secretWord: true } }`
  // dans le PrismaClient (Prisma >= 6.2) ou passer par publicPlayerSelect.
  secretWord String?

  turnOrder           Int           // 0 ou 1
  result              PlayerResult? // renseigné à la fin de la partie
  consecutiveTimeouts Int           @default(0) // abandon à 3

  createdAt DateTime @default(now())

  moves       Move[]
  powerUpUses PowerUpUse[]

  @@unique([gameId, turnOrder])
  @@unique([gameId, userId]) // un utilisateur ne rejoint qu'une fois une partie (NULL multiples autorisés pour le bot)
  @@index([userId])
  @@index([gameId])
}

// Historique en ajout seul (id auto-incrémenté = ordre chronologique)
model Move {
  id       Int        @id @default(autoincrement())
  gameId   String
  game     Game       @relation(fields: [gameId], references: [id], onDelete: Restrict)
  playerId String
  player   GamePlayer @relation(fields: [playerId], references: [id], onDelete: Restrict)

  type             MoveType
  letter           String?    @db.Char(1) // lettre demandée (normalisée)
  word             String?                // mot tenté (normalisé)
  result           MoveResult
  revealedPositions Int[]                 // positions révélées (index 0-based)

  createdAt DateTime @default(now())

  powerUpUse PowerUpUse?

  @@index([gameId])
  @@index([gameId, type])
  @@index([playerId])
}

// ─────────────────────────────────────────────
// Power-ups
// ─────────────────────────────────────────────

model PowerUpCatalog {
  id          String      @id @default(uuid())
  code        PowerUpType @unique
  name        String
  description String
  cost        Int         // source unique du coût, jamais fourni par le client
  availableInSolo  Boolean @default(true)
  availableInMulti Boolean @default(true)
  active      Boolean     @default(true)
  createdAt   DateTime    @default(now())
  updatedAt   DateTime    @updatedAt

  uses PowerUpUse[]
}

model PowerUpUse {
  id        String         @id @default(uuid())
  gameId    String
  game      Game           @relation(fields: [gameId], references: [id], onDelete: Restrict)
  playerId  String
  player    GamePlayer     @relation(fields: [playerId], references: [id], onDelete: Restrict)
  powerUpId String
  powerUp   PowerUpCatalog @relation(fields: [powerUpId], references: [id], onDelete: Restrict)

  costPaid  Int            // coût figé au moment de l'achat

  // Écriture comptable et coup associés (achat atomique)
  transactionId String?          @unique
  transaction   PointTransaction? @relation(fields: [transactionId], references: [id], onDelete: Restrict)
  moveId        Int?             @unique
  move          Move?            @relation(fields: [moveId], references: [id], onDelete: Restrict)

  createdAt DateTime @default(now())

  @@index([gameId])
  @@index([playerId])
  @@index([powerUpId])
}

// ─────────────────────────────────────────────
// Points
// ─────────────────────────────────────────────

// Journal en ajout seul. balance / lifetimePoints en sont des dénormalisations
// mises à jour dans la même transaction.
model PointTransaction {
  id        String      @id @default(uuid())
  userId    String
  user      User        @relation(fields: [userId], references: [id], onDelete: Restrict)
  gameId    String?
  game      Game?       @relation(fields: [gameId], references: [id], onDelete: Restrict)

  amount    Int         // signé : gain > 0, dépense < 0
  reason    PointReason

  createdAt DateTime    @default(now())

  powerUpUse PowerUpUse?

  @@index([userId, createdAt])
  @@index([gameId])
  // Idempotence du gain de victoire : appliquer en SQL un index unique partiel
  // sur (userId, gameId) WHERE reason IN ('WIN_SOLO','WIN_MULTI') (voir notes de migration).
}

// ─────────────────────────────────────────────
// Audit
// ─────────────────────────────────────────────

model AuditLog {
  id        String   @id @default(uuid())
  userId    String?
  user      User?    @relation(fields: [userId], references: [id], onDelete: SetNull)

  action    String   // ex. "AVATAR_UPDATED", "POWER_UP_PRICE_CHANGED"
  entity    String?  // ex. "Avatar"
  entityId  String?
  metadata  Json?    // jamais de mot secret ni de mot de passe

  createdAt DateTime @default(now())

  @@index([userId])
  @@index([entity, entityId])
  @@index([createdAt])
}
