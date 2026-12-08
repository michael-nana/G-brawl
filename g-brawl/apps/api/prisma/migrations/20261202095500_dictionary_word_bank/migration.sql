CREATE TABLE "DictionaryWord" (
    "id" TEXT NOT NULL,
    "word" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DictionaryWord_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DictionaryWord_word_key" ON "DictionaryWord"("word");
