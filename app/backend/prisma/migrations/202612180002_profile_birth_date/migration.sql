ALTER TABLE "User" ADD COLUMN "onboardingBirthDate" DATE;
ALTER TABLE "HouseholdMember" ADD COLUMN "birthDate" DATE;
ALTER TABLE "HouseholdMember" ALTER COLUMN "age" DROP NOT NULL;
ALTER TABLE "HouseholdMember" ADD CONSTRAINT "HouseholdMember_birthDate_or_legacy_age"
  CHECK (("birthDate" IS NOT NULL AND "age" IS NULL) OR ("birthDate" IS NULL AND "age" IS NOT NULL));
