DROP INDEX "Product_chainCode_ingredientId_city_key";
CREATE UNIQUE INDEX "Product_offer_key" ON "Product"("chainCode","ingredientId","city","sourceKind");
