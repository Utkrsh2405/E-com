-- CreateTable
CREATE TABLE "PerfSample" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "path" TEXT NOT NULL,
    "device" TEXT,
    "status" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PerfSample_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PerfSample_kind_createdAt_idx" ON "PerfSample"("kind", "createdAt");

-- CreateIndex
CREATE INDEX "PerfSample_createdAt_idx" ON "PerfSample"("createdAt");

