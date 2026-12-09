ALTER TABLE "User" ADD COLUMN "email" TEXT;
UPDATE "User" SET "email" = "username" || '@pending.invalid';
ALTER TABLE "User" ALTER COLUMN "email" SET NOT NULL;
CREATE UNIQUE INDEX "User_schoolId_email_key" ON "User"("schoolId", "email");