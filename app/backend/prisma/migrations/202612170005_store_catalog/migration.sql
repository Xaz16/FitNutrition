-- AlterTable
ALTER TABLE "PriceRefresh" ADD COLUMN     "auchan" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "StoreProduct" (
    "id" SERIAL NOT NULL,
    "chainCode" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "store" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "brand" TEXT,
    "category" TEXT NOT NULL,
    "categoryCodes" TEXT[],
    "url" TEXT NOT NULL,
    "imageUrl" TEXT,
    "packSize" DECIMAL(8,1),
    "packUnit" "Unit",
    "weighted" BOOLEAN NOT NULL,
    "priceRub" DECIMAL(10,2) NOT NULL,
    "oldPriceRub" DECIMAL(10,2),
    "discountUntil" DATE,
    "stockQty" DECIMAL(10,2) NOT NULL,
    "inStock" BOOLEAN NOT NULL DEFAULT true,
    "rating" DECIMAL(2,1),
    "kcalPer100" DECIMAL(6,1),
    "proteinPer100" DECIMAL(6,1),
    "fatPer100" DECIMAL(6,1),
    "carbsPer100" DECIMAL(6,1),
    "detailsAt" TIMESTAMP(3),
    "priceUpdatedAt" TIMESTAMP(3) NOT NULL,
    "ingredientId" INTEGER,

    CONSTRAINT "StoreProduct_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StoreProduct_city_ingredientId_idx" ON "StoreProduct"("city", "ingredientId");

-- CreateIndex
CREATE UNIQUE INDEX "StoreProduct_chainCode_city_externalId_key" ON "StoreProduct"("chainCode", "city", "externalId");

-- AddForeignKey
ALTER TABLE "StoreProduct" ADD CONSTRAINT "StoreProduct_chainCode_fkey" FOREIGN KEY ("chainCode") REFERENCES "RetailChain"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreProduct" ADD CONSTRAINT "StoreProduct_ingredientId_fkey" FOREIGN KEY ("ingredientId") REFERENCES "Ingredient"("id") ON DELETE SET NULL ON UPDATE CASCADE;

