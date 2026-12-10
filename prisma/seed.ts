import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { PERMISSIONS, ROLE_PERMISSIONS, expandPermissions } from "../src/lib/rbac";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

async function main() {
  for (const key of PERMISSIONS) {
    await db.permission.upsert({ where: { key }, update: {}, create: { key } });
  }
  const perms = await db.permission.findMany();
  for (const name of Object.keys(ROLE_PERMISSIONS)) {
    const role = await db.role.upsert({ where: { name }, update: { isSystem: true }, create: { name, isSystem: true } });
    const allowed = new Set(expandPermissions(name));
    // Additive only: never remove grants an admin may have customised on a built-in role.
    await db.rolePermission.createMany({
      data: perms.filter((p) => allowed.has(p.key as never)).map((p) => ({ roleId: role.id, permissionId: p.id })),
      skipDuplicates: true,
    });
  }

  const email = process.env.SEED_ADMIN_EMAIL;
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (email && password) {
    const role = await db.role.findUniqueOrThrow({ where: { name: "SUPER_ADMIN" } });
    await db.user.upsert({
      where: { email },
      update: {},
      create: { email, name: "Admin", passwordHash: await bcrypt.hash(password, 12), roleId: role.id },
    });
    console.log(`Seeded super admin ${email}`);
  } else {
    console.log("Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD to create the first admin.");
  }
}

async function seedCommerceDefaults() {
  if ((await db.market.count()) === 0) {
    await db.market.create({ data: { name: "India", handle: "india", countries: ["IN"], currency: "INR", isPrimary: true, includesTax: true } });
    console.log("Seeded primary market India (INR)");
  }
  if ((await db.shippingZone.count()) === 0) {
    await db.shippingZone.create({
      data: {
        name: "India",
        countries: ["IN"],
        rates: {
          create: [
            { name: "Standard", type: "FLAT", pricePaise: 4900, etaMinDays: 3, etaMaxDays: 7, position: 0 },
            { name: "Free shipping", type: "FREE", pricePaise: 0, minSubtotalPaise: 99900, etaMinDays: 3, etaMaxDays: 7, position: 1 },
          ],
        },
      },
    });
    console.log("Seeded shipping zone India");
  }
  if ((await db.taxRule.count()) === 0) {
    await db.taxRule.create({ data: { name: "GST 18%", country: "IN", rateBp: 1800, inclusive: true } });
    console.log("Seeded GST 18% inclusive tax rule");
  }
}

async function seedDemoCatalog() {
  const collection = await db.collection.upsert({
    where: { slug: "demo-everyday" },
    update: {},
    create: { title: "Everyday Goods", slug: "demo-everyday" },
  });
  const products = [
    { title: "Canvas Tote", slug: "demo-canvas-tote", sku: "DEMO-TOTE", pricePaise: 49900, stock: 20 },
    { title: "Ceramic Mug", slug: "demo-ceramic-mug", sku: "DEMO-MUG", pricePaise: 29900, stock: 20 },
    { title: "Steel Bottle", slug: "demo-steel-bottle", sku: "DEMO-BOTTLE", pricePaise: 79900, stock: 20 },
  ];

  for (const [position, item] of products.entries()) {
    const product = await db.product.upsert({
      where: { slug: item.slug },
      update: {},
      create: {
        title: item.title,
        slug: item.slug,
        description: `${item.title} - sample catalog item for local development.`,
        status: "ACTIVE",
        vendor: "Demo Store",
        productType: "Accessories",
        tags: ["demo"],
        publishedAt: new Date(),
      },
    });
    await db.productVariant.upsert({
      where: { sku: item.sku },
      update: {},
      create: { productId: product.id, sku: item.sku, pricePaise: item.pricePaise, stock: item.stock },
    });
    await db.productCollection.upsert({
      where: { productId_collectionId: { productId: product.id, collectionId: collection.id } },
      update: { sortOrder: position },
      create: { productId: product.id, collectionId: collection.id, sortOrder: position },
    });
  }
  console.log("Seeded demo collection and 3 sample products");
}

main()
  .then(seedCommerceDefaults)
  .then(seedDemoCatalog)
  .finally(() => db.$disconnect());
