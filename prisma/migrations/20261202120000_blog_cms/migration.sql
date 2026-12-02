CREATE TYPE "BlogStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'PUBLISHED');

ALTER TABLE "BlogPost"
  ADD COLUMN "excerpt" TEXT,
  ADD COLUMN "featuredImage" TEXT,
  ADD COLUMN "featuredImageAlt" TEXT,
  ADD COLUMN "authorName" TEXT,
  ADD COLUMN "category" TEXT,
  ADD COLUMN "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "status" "BlogStatus" NOT NULL DEFAULT 'DRAFT',
  ADD COLUMN "seoTitle" TEXT,
  ADD COLUMN "seoDescription" TEXT,
  ADD COLUMN "seoKeywords" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "canonicalUrl" TEXT,
  ADD COLUMN "ogImage" TEXT,
  ADD COLUMN "noindex" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "readingMinutes" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

UPDATE "BlogPost" SET "status" = 'PUBLISHED' WHERE "publishedAt" IS NOT NULL;
UPDATE "BlogPost" SET "readingMinutes" = GREATEST(1, CEIL(COALESCE(array_length(regexp_split_to_array(trim("body"), '\s+'), 1), 0) / 220.0)::int);

CREATE INDEX "BlogPost_status_publishedAt_idx" ON "BlogPost"("status", "publishedAt");
CREATE INDEX "BlogPost_category_idx" ON "BlogPost"("category");
