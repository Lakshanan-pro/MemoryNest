-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "avatar" TEXT,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "token" TEXT,
    "expires" TIMESTAMP(3),
    "created" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "uid" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Scrapbook" (
    "id" TEXT NOT NULL,
    "uid" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "display" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "dedication" TEXT NOT NULL,
    "cover" TEXT,
    "theme" INTEGER NOT NULL,
    "closed" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Scrapbook_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Question" (
    "id" TEXT NOT NULL,
    "bid" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "required" BOOLEAN NOT NULL,
    "long" BOOLEAN NOT NULL,
    "photos" INTEGER NOT NULL,
    "created" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Question_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Respondent" (
    "id" TEXT NOT NULL,
    "bid" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "created" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Respondent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Submission" (
    "id" TEXT NOT NULL,
    "bid" TEXT NOT NULL,
    "rid" TEXT NOT NULL,
    "nonce" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "created" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Submission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Answer" (
    "id" TEXT NOT NULL,
    "sid" TEXT NOT NULL,
    "qid" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "created" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Answer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnswerPhoto" (
    "id" TEXT NOT NULL,
    "aid" TEXT NOT NULL,
    "ref" TEXT NOT NULL,
    "created" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnswerPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PDFExportJob" (
    "id" TEXT NOT NULL,
    "bid" TEXT NOT NULL,
    "selection" JSONB NOT NULL,
    "created" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PDFExportJob_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_token_key" ON "User"("token");

-- CreateIndex
CREATE INDEX "Session_uid_idx" ON "Session"("uid");

-- CreateIndex
CREATE INDEX "Scrapbook_uid_idx" ON "Scrapbook"("uid");

-- CreateIndex
CREATE INDEX "Question_bid_position_idx" ON "Question"("bid", "position");

-- CreateIndex
CREATE INDEX "Respondent_bid_idx" ON "Respondent"("bid");

-- CreateIndex
CREATE INDEX "Submission_bid_created_idx" ON "Submission"("bid", "created");

-- CreateIndex
CREATE UNIQUE INDEX "Submission_bid_nonce_key" ON "Submission"("bid", "nonce");

-- CreateIndex
CREATE INDEX "Answer_sid_idx" ON "Answer"("sid");

-- CreateIndex
CREATE UNIQUE INDEX "AnswerPhoto_ref_key" ON "AnswerPhoto"("ref");

-- CreateIndex
CREATE INDEX "AnswerPhoto_aid_idx" ON "AnswerPhoto"("aid");

-- CreateIndex
CREATE INDEX "PDFExportJob_bid_idx" ON "PDFExportJob"("bid");

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_uid_fkey" FOREIGN KEY ("uid") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Scrapbook" ADD CONSTRAINT "Scrapbook_uid_fkey" FOREIGN KEY ("uid") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Question" ADD CONSTRAINT "Question_bid_fkey" FOREIGN KEY ("bid") REFERENCES "Scrapbook"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Respondent" ADD CONSTRAINT "Respondent_bid_fkey" FOREIGN KEY ("bid") REFERENCES "Scrapbook"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Submission" ADD CONSTRAINT "Submission_bid_fkey" FOREIGN KEY ("bid") REFERENCES "Scrapbook"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Submission" ADD CONSTRAINT "Submission_rid_fkey" FOREIGN KEY ("rid") REFERENCES "Respondent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Answer" ADD CONSTRAINT "Answer_sid_fkey" FOREIGN KEY ("sid") REFERENCES "Submission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnswerPhoto" ADD CONSTRAINT "AnswerPhoto_aid_fkey" FOREIGN KEY ("aid") REFERENCES "Answer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PDFExportJob" ADD CONSTRAINT "PDFExportJob_bid_fkey" FOREIGN KEY ("bid") REFERENCES "Scrapbook"("id") ON DELETE CASCADE ON UPDATE CASCADE;

