CREATE TABLE "PlanPrice" (
  "planId" UUID NOT NULL REFERENCES "MealPlan"("id") ON DELETE CASCADE,
  "chainCode" TEXT NOT NULL, "city" TEXT NOT NULL, "ingredientId" INTEGER NOT NULL,
  "title" TEXT NOT NULL, "packSize" DECIMAL(8,1) NOT NULL CHECK ("packSize">0),
  "priceRub" DECIMAL(10,2) NOT NULL CHECK ("priceRub">0),
  "priceUpdatedAt" TIMESTAMP(3) NOT NULL,
  PRIMARY KEY ("planId","chainCode","city","ingredientId")
);
