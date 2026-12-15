import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import path from "node:path";

let fullPath = path.dirname(fileURLToPath(import.meta.url))
const dbPath = path.resolve(fullPath, "db.db");

export const db = new DatabaseSync(dbPath);
db.exec("PRAGMA foreign_keys = ON;");

createTables();

function columnNames(table) {
  return db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
}

function tableExists(table) {
  return db.prepare(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?`).get(table) !== undefined;
}

function createTables() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS "brands" (
      "BrandID"   INTEGER PRIMARY KEY,
      "BrandName" TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS "categories" (
      "CategoryID"  INTEGER PRIMARY KEY,
      "Name"        TEXT NOT NULL,
      "Description" TEXT
    );
    CREATE TABLE IF NOT EXISTS "providers" (
      "ProviderID" INTEGER PRIMARY KEY,
      "Name"       TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS "models" (
      "ModelID" INTEGER PRIMARY KEY,
      "Name"    TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS "listings" (
      "ListingID"  INTEGER PRIMARY KEY,
      "BrandID"    INTEGER NOT NULL,
      "Price"      REAL NOT NULL,
      "InStock"    INTEGER NOT NULL,
      "ScrapedAt"  INTEGER NOT NULL,
      "CategoryID" INTEGER NOT NULL,
      "ModelID"    INTEGER NOT NULL,
      "ProductID"  INTEGER,
      FOREIGN KEY("BrandID")    REFERENCES "brands"("BrandID"),
      FOREIGN KEY("CategoryID") REFERENCES "categories"("CategoryID"),
      FOREIGN KEY("ModelID")    REFERENCES "models"("ModelID"),
      FOREIGN KEY("ProductID")  REFERENCES "products"("ProductID")
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS "products" (
      "ProductID"   INTEGER PRIMARY KEY,
      "BrandID"     INTEGER,
      "ModelID"     INTEGER,
      "CategoryID"  INTEGER,
      "Name"        TEXT NOT NULL,
      "Description" TEXT,
      "Image"       TEXT,
      "CreatedAt"   INTEGER NOT NULL,
      "UpdatedAt"   INTEGER NOT NULL,
      FOREIGN KEY("BrandID")    REFERENCES "brands"("BrandID"),
      FOREIGN KEY("ModelID")    REFERENCES "models"("ModelID"),
      FOREIGN KEY("CategoryID") REFERENCES "categories"("CategoryID")
    );
  `);

  if (tableExists("products") && !columnNames("products").includes("Image")) {
    db.exec(`ALTER TABLE "products" ADD COLUMN "Image" TEXT;`);
  }

  if (tableExists("products") && !columnNames("products").includes("GTIN")) {
    db.exec(`ALTER TABLE "products" ADD COLUMN "GTIN" TEXT;`);
  }
  db.exec(`CREATE INDEX IF NOT EXISTS idx_products_gtin ON "products"("GTIN");`);

  db.exec(`
    CREATE TABLE IF NOT EXISTS "product_prices" (
      "PriceID"    INTEGER PRIMARY KEY,
      "ProductID"  INTEGER NOT NULL,
      "ProviderID" INTEGER NOT NULL,
      "ListingID"  INTEGER,
      "Price"      REAL NOT NULL,
      "InStock"    INTEGER NOT NULL DEFAULT 0,
      "UpdatedAt"  INTEGER NOT NULL,
      FOREIGN KEY("ProductID")  REFERENCES "products"("ProductID"),
      FOREIGN KEY("ProviderID") REFERENCES "providers"("ProviderID"),
      FOREIGN KEY("ListingID")  REFERENCES "listings"("ListingID"),
      UNIQUE("ProductID", "ProviderID")
    );
  `);

  if (tableExists("listings") && !columnNames("listings").includes("ProductID")) {
    db.exec(`ALTER TABLE "listings" ADD COLUMN "ProductID" INTEGER REFERENCES "products"("ProductID");`);
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS "listing_ids" (
      "source"    TEXT NOT NULL,
      "ref"       TEXT NOT NULL,
      "listingId" INTEGER NOT NULL,
      PRIMARY KEY ("source", "ref")
    );
  `);
}

function nextId(table, idCol) {
  return db.prepare(`SELECT COALESCE(MAX(${idCol}), 0) + 1 AS id FROM ${table}`).get().id;
}

function listingIdFor(source, ref) {
  const found = db.prepare(`SELECT listingId FROM listing_ids WHERE source = ? AND ref = ?`).get(source, String(ref));
  if (found) return found.listingId;

  const next = nextId("listing_ids", "listingId");
  db.prepare(`INSERT INTO listing_ids (source, ref, listingId) VALUES (?, ?, ?)`).run(source, String(ref), next);
  return next;
}

function clean(s, fallback){
  const v = (s ?? "").toString().trim();
  return v || fallback;
};

export function normaliseModel(s) {
  return (s ?? "").toString().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function normaliseGtin(s) {
  const digits = (s ?? "").toString().replace(/[^0-9]/g, "");
  return /^\d{8,14}$/.test(digits) ? digits : "";
}


export function getOrCreateBrand(name) {
  const v = clean(name, "Unknown");
  const found = db.prepare(`SELECT BrandID AS id FROM brands WHERE BrandName = ? COLLATE NOCASE LIMIT 1`).get(v);
  if (found) return found.id;
  const id = nextId("brands", "BrandID");
  db.prepare(`INSERT INTO brands (BrandID, BrandName) VALUES (?, ?)`).run(id, v);
  return id;
}


const CATEGORY_KEYWORDS = {
  GPU: ["gpu", "graphics card", "video card"],
  CPU: ["cpu", "processor"],
  Laptops: ["laptop", "macbook", "chromebook", "notebook", "ultrabook"],
  Computers: ["desktop", "pc", "computer", "imac", "mac mini", "workstation", "monitor", "keyboard", "mouse", "printer", "router", "storage", "ssd", "ram", "motherboard", "webcam"],
  Phones: ["phone", "iphone", "mobile", "smartphone", "tablet", "ipad", "smartwatch", "apple watch", "earbud", "headphone", "airpod"],
};

export function canonicalCategory(name) {
  const v = (name ?? "").toString().trim().toLowerCase();
  if (!v) {
    return "Other";
  }
  for (const canonical in CATEGORY_KEYWORDS) {
    const keywords = CATEGORY_KEYWORDS[canonical];
    for (const keyword of keywords) {
      if (v.includes(keyword)) {
        return canonical;
      }
    }
  }
  return "Other";
}

export function getOrCreateCategory(name, description = "") {
  const v = canonicalCategory(name);
  const found = db.prepare(`SELECT CategoryID AS id FROM categories WHERE Name = ? LIMIT 1`).get(v);
  if (found) {
    if (description) {
      db.prepare(`UPDATE categories SET Description = ? WHERE CategoryID = ? AND (Description IS NULL OR Description = '')`)
        .run(description, found.id);
    }
    return found.id;
  }
  const id = nextId("categories", "CategoryID");
  db.prepare(`INSERT INTO categories (CategoryID, Name, Description) VALUES (?, ?, ?)`)
    .run(id, v, description ?? "");
  return id;
}


export function getOrCreateProvider(name) {
  const v = clean(name, "JB Hi-Fi");
  const found = db.prepare(`SELECT ProviderID AS id FROM providers WHERE Name = ? LIMIT 1`).get(v);
  if (found) return found.id;
  const id = nextId("providers", "ProviderID");
  db.prepare(`INSERT INTO providers (ProviderID, Name) VALUES (?, ?)`).run(id, v);
  return id;
}


export function getOrCreateModel(name) {
  const v = clean(name, "Unknown");
  const target = normaliseModel(v);
  if (target) {
    const found = db.prepare(`SELECT ModelID AS id, Name FROM models`).all()
      .find((m) => normaliseModel(m.Name) === target);
    if (found) return found.id;
  }
  const id = nextId("models", "ModelID");
  db.prepare(`INSERT INTO models (ModelID, Name) VALUES (?, ?)`).run(id, v);
  return id;
}


function findProductId({ brandId, modelId, gtin }) {
  if (gtin) {
    const byGtin = db.prepare(`SELECT ProductID AS id FROM products WHERE GTIN = ? LIMIT 1`).get(gtin);
    if (byGtin) return byGtin.id;
  }
  if (!brandId || !modelId) return null;
  const row = db.prepare(`SELECT ProductID AS id FROM products WHERE BrandID = ? AND ModelID = ? LIMIT 1`)
    .get(brandId, modelId);
  return row ? row.id : null;
}


export function getOrCreateProduct({ brandId, modelId, categoryId, name, description, image, gtin }) {
  const now = Date.now();
  const nameClean = clean(name, "Unknown product");
  const gtinClean = normaliseGtin(gtin);

  let id = findProductId({ brandId, modelId, gtin: gtinClean });

  if (id) {
    db.prepare(`
      UPDATE products SET
        Name        = CASE WHEN Name IS NULL OR Name = '' OR Name = 'Unknown product' THEN ? ELSE Name END,
        Description = COALESCE(NULLIF(Description, ''), ?),
        CategoryID  = COALESCE(CategoryID, ?),
        Image       = COALESCE(NULLIF(Image, ''), ?),
        GTIN        = COALESCE(NULLIF(GTIN, ''), ?),
        UpdatedAt   = ?
      WHERE ProductID = ?
    `).run(nameClean, description ?? "", categoryId ?? null, image ?? null, gtinClean || null, now, id);
    return id;
  }

  id = nextId("products", "ProductID");
  db.prepare(`
    INSERT INTO products (ProductID, BrandID, ModelID, CategoryID, Name, Description, Image, GTIN, CreatedAt, UpdatedAt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, brandId ?? null, modelId ?? null, categoryId ?? null, nameClean, description ?? "", image ?? null, gtinClean || null, now, now);
  return id;
}


const upsertPriceStmt = db.prepare(`
  INSERT INTO product_prices (PriceID, ProductID, ProviderID, ListingID, Price, InStock, UpdatedAt)
  VALUES (?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(ProductID, ProviderID) DO UPDATE SET
    ListingID = excluded.ListingID,
    Price     = excluded.Price,
    InStock   = excluded.InStock,
    UpdatedAt = excluded.UpdatedAt
`);

export function upsertProductPrice({ productId, providerId, listingId, price, inStock, updatedAt }) {
  const existing = db.prepare(`SELECT PriceID AS id FROM product_prices WHERE ProductID = ? AND ProviderID = ?`)
    .get(productId, providerId);
  const priceId = existing ? existing.id : nextId("product_prices", "PriceID");
  upsertPriceStmt.run(
    priceId,
    productId,
    providerId,
    listingId ?? null,
    price ?? 0,
    inStock ? 1 : 0,
    updatedAt ?? Date.now()
  );
}


const upsertListingStmt = db.prepare(`
  INSERT INTO listings (ListingID, BrandID, Price, InStock, ScrapedAt, CategoryID, ModelID, ProductID)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(ListingID) DO UPDATE SET
    BrandID    = excluded.BrandID,
    Price      = excluded.Price,
    InStock    = excluded.InStock,
    ScrapedAt  = excluded.ScrapedAt,
    CategoryID = excluded.CategoryID,
    ModelID    = excluded.ModelID,
    ProductID  = excluded.ProductID
`);

export function upsertListing({ listingId, brandId, price, inStock, scrapedAt, categoryId, modelId, productId }) {
  upsertListingStmt.run(
    Number(listingId),
    String(brandId),
    price ?? 0,
    inStock ? 1 : 0,
    scrapedAt ?? Date.now(),
    categoryId,
    modelId,
    productId ?? null
  );
}


function persistRow({
  variantId, brand, model, category, categoryDescription, provider,
  price, inStock, scrapedAt, title, description, image, listingKey, gtin
}) {
  const listingId = listingKey ? listingIdFor(listingKey.source, listingKey.ref) : Number(variantId);
  if (listingId === undefined || listingId === null || Number.isNaN(listingId)) return null;

  const brandId = getOrCreateBrand(brand);
  const categoryId = getOrCreateCategory(category, categoryDescription);
  const modelId = getOrCreateModel(model);
  const providerId = getOrCreateProvider(provider);
  const scrapedAtMs = scrapedAt ?? Date.now();

  const productId = getOrCreateProduct({
    brandId,
    modelId,
    categoryId,
    name: title,
    description,
    image,
    gtin,
  });

  upsertListing({
    listingId,
    brandId,
    price,
    inStock,
    scrapedAt: scrapedAtMs,
    categoryId,
    modelId,
    productId,
  });

  upsertProductPrice({
    productId,
    providerId,
    listingId,
    price,
    inStock,
    updatedAt: scrapedAtMs,
  });

  return { listingId, productId, brandId, categoryId, modelId, providerId };
}


export function saveSearchHits(hits = []) {
  let saved = 0;
  for (const h of hits) {
    if (!h || h.variant_id === undefined) continue;

    const brand = h.product?.brand || h.vendor || h.google_tag_manager?.brand || h.preamble;
    const model = h.product?.model || h.sku || h.objectID || h.title;
    const gtin = h.product?.gtin || h.gtin || h.barcode || "";
    const category = h.category || h.department?.description || h.product_type;
    const categoryDescription =
      h.product?.productGroupName || h.productGroup?.description || h.google_tag_manager?.category || "";

    const provider = h.product?.seller?.name || (h.isMarketplace ? "JB Hi-Fi Marketplace" : "JB Hi-Fi");

    const price = h.pricing?.displayPriceInc ?? h.price ?? 0;
    const status = h.availability?.overallStatus || h.overallStatus || "";
    const inStock = status === "InStock";

    persistRow({
      variantId: h.variant_id,
      brand,
      model,
      gtin,
      category,
      categoryDescription,
      provider,
      price,
      inStock,
      scrapedAt: Date.now(),
      title: h.title || h.primary_title,
      description: categoryDescription,
      image: h.product_image || h.product?.image || null,
    });
    saved++;
  }
  return saved;
}

export function saveProductDetail(variantId, p = {}) {
  const brand = p.Product?.Brand || p.Product?.Seller?.name || p.CategoryBrand?.split(".")?.pop();
  const model = p.Product?.Model || p.Id;
  const category = p.Category?.Name || p.Department?.Description;
  const categoryDescription = p.ProductGroup?.Description || p.Department?.Description || "";

  const provider =
    p.Product?.Seller?.name ||
    p.Product?.Seller?.Name ||
    p.Product?.seller?.name ||
    (p.IsMarketplace ? "JB Hi-Fi Marketplace" : "JB Hi-Fi");

  const price = p.Price?.DisplayPriceInc ?? 0;
  const inStock = p.Availability?.OverallStatus === "InStock";

  const title = p.Product?.Seo?.Title || p.Product?.Title || p.Product?.Name || null;
  const description = p.Product?.Seo?.Description || p.Product?.Description || categoryDescription;

  return persistRow({
    variantId,
    brand,
    model,
    category,
    categoryDescription,
    provider,
    price,
    inStock,
    scrapedAt: Date.now(),
    title,
    description,
    image: p.Product?.ImageUrl || p.Product?.Image || p.Product?.Media?.[0]?.Url || null,
  });
}


function tggHitToOffer(h) {
  const tgg = h.meta?.tgg ?? {};
  return {
    variantId: h.objectID,                                 
    brand: h.vendor,
    model: tgg.model_number || h.sku || h.objectID,
    gtin: h.barcode,
    category: tgg.l3category || tgg.l2category || h.category?.lvl3,
    categoryDescription: tgg.breadcrumb || h.category?.lvl3 || tgg.l1category || "",
    provider: "The Good Guys",
    price: h.price ?? h.variants_min_price ?? 0,
    inStock: tgg.buyable === true,
    title: h.title,
    description: h.body_html_safe || tgg.breadcrumb || "",
    image: h.product_image || h.image || null,
  };
}

export function saveTGGHits(hits = []) {
  let saved = 0;
  for (const h of hits) {
    if (!h || h.objectID === undefined) continue;
    persistRow({ ...tggHitToOffer(h), scrapedAt: Date.now() });
    saved++;
  }
  return saved;
}

export function saveTGGProduct(hit) {
  if (!hit || hit.objectID === undefined) return null;
  return persistRow({ ...tggHitToOffer(hit), scrapedAt: Date.now() });
}


function hnHitToOffer(h) {
  const model = h.mpn || h.gtin || h.sku || String(h.id);
  const brand = h.brand || (h.title ? h.title.split(/\s+/)[0] : "") || h.sku;
  return {
    variantId: h.id,
    brand,
    model,
    gtin: h.gtin,
    category: h.product_type || "Uncategorized",
    categoryDescription: h.availability_msg || "",
    provider: "Harvey Norman",
    price: h.price ?? 0,
    inStock: h.in_stock === true,
    title: h.title || h.name,
    description: h.description || h.availability_msg || "",
    image: h.image || null,
  };
}

export function saveHNHits(hits = []) {
  let saved = 0;
  for (const h of hits) {
    if (!h || h.id === undefined) continue;
    persistRow({ ...hnHitToOffer(h), scrapedAt: Date.now() });
    saved++;
  }
  return saved;
}

export function saveHNProduct(hit) {
  if (!hit || hit.id === undefined) return null;
  return persistRow({ ...hnHitToOffer(hit), scrapedAt: Date.now() });
}


function owHitToOffer(h) {
  return {
    listingKey: { source: "officeworks", ref: String(h.sku ?? h.id) },
    variantId: h.sku ?? h.id,
    model: h.manufacturerPartNumber || h.mpn || h.sku,
    gtin: h.gtin,
    brand: h.brand,
    category: h.category || "Uncategorized",
    categoryDescription: h.categoryDescription || "",
    provider: "Officeworks",
    price: h.price ?? 0,
    inStock: h.in_stock === true,
    title: h.title || h.name,
    description: h.description || "",
    image: h.image || null,
  };
}

export function saveOWHits(hits = []) {
  let saved = 0;
  for (const h of hits) {
    if (!h || (h.sku === undefined && h.id === undefined)) continue;
    persistRow({ ...owHitToOffer(h), scrapedAt: Date.now() });
    saved++;
  }
  return saved;
}

export function saveOWProduct(hit) {
  if (!hit || (hit.sku === undefined && hit.id === undefined)) return null;
  return persistRow({ ...owHitToOffer(hit), scrapedAt: Date.now() });
}

export function listBrands() {
  return db.prepare(`SELECT BrandID, BrandName FROM brands ORDER BY BrandName COLLATE NOCASE`).all();
}

export function listCategories() {
  return db.prepare(`SELECT CategoryID, Name FROM categories ORDER BY Name COLLATE NOCASE`).all();
}

export function listProviders() {
  return db.prepare(`SELECT ProviderID, Name FROM providers ORDER BY Name COLLATE NOCASE`).all();
}

export function countProductsMatching(search) {
  const words = String(search ?? "").split(/\s+/).filter(Boolean);
  if (!words.length) {
    return db.prepare("SELECT COUNT(*) AS c FROM products").get().c;
  }
  const where = words.map(() => "Name LIKE ?").join(" AND ");
  const params = words.map((word) => `%${word}%`);
  return db.prepare(`SELECT COUNT(*) AS c FROM products WHERE ${where}`).get(...params).c;
}

export function countRows() {
  const t = (name) => db.prepare(`SELECT COUNT(*) AS c FROM ${name}`).get().c;
  return {
    brands: t("brands"),
    categories: t("categories"),
    providers: t("providers"),
    models: t("models"),
    products: t("products"),
    listings: t("listings"),
    product_prices: t("product_prices"),
  };
}


const PRODUCT_SORTS = {
  name: "p.Name COLLATE NOCASE",
  brand: "b.BrandName COLLATE NOCASE",
  category: "c.Name COLLATE NOCASE",
  newest: "p.CreatedAt DESC",
  oldest: "p.CreatedAt",
};

export function listProducts({ brandId, categoryId, providerId, search, inStock, sort } = {}) {
  const where = [];
  const params = [];
  if (brandId) { where.push("p.BrandID = ?"); params.push(brandId); }
  if (categoryId) { where.push("p.CategoryID = ?"); params.push(categoryId); }
  if (search) {
    const words = search.split(/\s+/).filter(Boolean);
    for (const word of words) {
      where.push("p.Name LIKE ?");
      params.push(`%${word}%`);
    }
  }
  if (providerId) { 
    where.push("EXISTS (SELECT 1 FROM product_prices x WHERE x.ProductID = p.ProductID AND x.ProviderID = ?)"); 
    params.push(providerId); 
  }

  if (inStock) { 
    where.push("EXISTS (SELECT 1 FROM product_prices x WHERE x.ProductID = p.ProductID AND x.InStock = 1)"); 
  }
  
  const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const order = PRODUCT_SORTS[sort] ?? PRODUCT_SORTS.name;

  const products = db.prepare(`
    SELECT p.ProductID, p.Name, p.Description, p.Image, p.CreatedAt, p.UpdatedAt,
           b.BrandID, b.BrandName, c.CategoryID, c.Name AS CategoryName
    FROM products p
    LEFT JOIN brands b     ON b.BrandID = p.BrandID
    LEFT JOIN categories c ON c.CategoryID = p.CategoryID
    ${clause}
    ORDER BY ${order}
  `).all(...params);

  const priceStmt = db.prepare(`
    SELECT pp.PriceID, pp.Price, pp.InStock, pp.UpdatedAt, pp.ListingID,
           pr.ProviderID, pr.Name AS ProviderName
    FROM product_prices pp
    JOIN providers pr ON pr.ProviderID = pp.ProviderID
    WHERE pp.ProductID = ?
    ORDER BY pp.Price
  `);

  return products.map((p) => {
    const prices = priceStmt.all(p.ProductID);
    const inStockPrices = prices.filter((x) => x.InStock).map((x) => x.Price);
    return {
      ...p,
      provider_count: prices.length,
      lowest_price: inStockPrices.length ? Math.min(...inStockPrices) : (prices.length ? Math.min(...prices.map(x => x.Price)) : null),
      lowest_in_stock_price: inStockPrices.length ? Math.min(...inStockPrices) : null,
      prices,
    };
  });
}

export function getProduct(productId) {
  const p = db.prepare(`
    SELECT p.ProductID, p.Name, p.Description, p.Image, p.CreatedAt, p.UpdatedAt,
           b.BrandID, b.BrandName, c.CategoryID, c.Name AS CategoryName, m.ModelID, m.Name AS ModelName
    FROM products p
    LEFT JOIN brands b     ON b.BrandID = p.BrandID
    LEFT JOIN categories c ON c.CategoryID = p.CategoryID
    LEFT JOIN models m     ON m.ModelID = p.ModelID
    WHERE p.ProductID = ?
  `).get(productId);

  if (!p) return null;

  const prices = db.prepare(`
    SELECT pp.PriceID, pp.Price, pp.InStock, pp.UpdatedAt, pp.ListingID,
           pr.ProviderID, pr.Name AS ProviderName
    FROM product_prices pp
    JOIN providers pr ON pr.ProviderID = pp.ProviderID
    WHERE pp.ProductID = ?
    ORDER BY pp.Price
  `).all(productId);

  const listings = db.prepare(`
    SELECT l.ListingID, l.Price, l.InStock, l.ScrapedAt, l.ModelID
    FROM listings l
    WHERE l.ProductID = ?
    ORDER BY l.Price
  `).all(productId);

  return { ...p, prices, listings };
}
