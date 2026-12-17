ALTER TABLE "Product" ADD COLUMN "city" TEXT NOT NULL DEFAULT 'Ижевск',
ADD COLUMN "store" TEXT NOT NULL DEFAULT 'Учебный магазин',
ADD COLUMN "sourceKind" TEXT NOT NULL DEFAULT 'demo',
ADD COLUMN "sourceUrl" TEXT,
ADD COLUMN "externalId" TEXT;
DROP INDEX "Product_chainCode_ingredientId_key";
CREATE UNIQUE INDEX "Product_chainCode_ingredientId_city_key" ON "Product"("chainCode", "ingredientId", "city");
ALTER TABLE "AiAnalysis" ADD COLUMN "provider" TEXT NOT NULL DEFAULT 'rules';
