ALTER TABLE "User"
  ADD COLUMN "username" TEXT;

CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

ALTER TABLE "Member"
  ADD COLUMN "accessCode" TEXT;

CREATE UNIQUE INDEX "Member_tenantId_accessCode_key" ON "Member"("tenantId", "accessCode");

ALTER TABLE "AthleteProfile"
  ADD COLUMN "waterGoalMl" INTEGER NOT NULL DEFAULT 2500,
  ADD COLUMN "customGymName" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "customGymRenewalDate" TIMESTAMP(3),
  ADD COLUMN "customGymPassCode" TEXT NOT NULL DEFAULT '';

ALTER TABLE "AthleteRoutine"
  ADD COLUMN "exercises" JSONB;

CREATE TABLE "AthleteCheckin" (
  "id" TEXT NOT NULL,
  "profileId" TEXT NOT NULL,
  "gymName" TEXT NOT NULL,
  "note" TEXT,
  "checkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AthleteCheckin_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AthleteCheckin_profileId_checkedAt_idx" ON "AthleteCheckin"("profileId", "checkedAt");

ALTER TABLE "AthleteCheckin"
  ADD CONSTRAINT "AthleteCheckin_profileId_fkey"
  FOREIGN KEY ("profileId") REFERENCES "AthleteProfile"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "AthleteWeightLog" (
  "id" TEXT NOT NULL,
  "profileId" TEXT NOT NULL,
  "weightKg" DOUBLE PRECISION NOT NULL,
  "loggedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AthleteWeightLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AthleteWeightLog_profileId_loggedAt_idx" ON "AthleteWeightLog"("profileId", "loggedAt");

ALTER TABLE "AthleteWeightLog"
  ADD CONSTRAINT "AthleteWeightLog_profileId_fkey"
  FOREIGN KEY ("profileId") REFERENCES "AthleteProfile"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
