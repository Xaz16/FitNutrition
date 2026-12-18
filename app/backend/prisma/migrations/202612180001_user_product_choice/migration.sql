CREATE TABLE "UserProductChoice" (
  "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "chainCode" TEXT NOT NULL,
  "city" TEXT NOT NULL,
  "ingredientId" INTEGER NOT NULL,
  "externalId" TEXT NOT NULL,
  PRIMARY KEY ("userId", "chainCode", "city", "ingredientId")
);
