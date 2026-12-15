CREATE TABLE "SubmissionPhoto" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sid" TEXT NOT NULL,
    "ref" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "created" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SubmissionPhoto_sid_fkey" FOREIGN KEY ("sid") REFERENCES "Submission" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "SubmissionPhoto_ref_key" ON "SubmissionPhoto"("ref");
CREATE INDEX "SubmissionPhoto_sid_position_idx" ON "SubmissionPhoto"("sid","position");
