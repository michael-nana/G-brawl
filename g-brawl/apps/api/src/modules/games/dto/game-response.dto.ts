export type PublicGamePlayer = {
  id: string;
  userId: string | null;
  nickname: string;
  avatar: { id: string; name: string; imageUrl: string } | null;
  isBot: boolean;
  turnOrder: number;
  pattern: string | null;
  guessedLetters: string[];
  result: string | null;
  secretWord?: string;
};

export type PublicMove = {
  id: number;
  playerId: string;
  nickname: string;
  type: string;
  letter: string | null;
  word: string | null;
  result: string;
  revealedPositions: number[];
  createdAt: Date;
};

export type PublicGame = {
  id: string;
  mode: string;
  status: string;
  endReason: string | null;
  roomCode: string | null;
  currentPlayerId: string | null;
  turnDeadline: Date | null;
  createdAt: Date;
  startedAt: Date | null;
  finishedAt: Date | null;
  players: PublicGamePlayer[];
};
