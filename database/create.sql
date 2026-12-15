PRAGMA foreign_keys = ON;

CREATE TABLE brands (
    BrandID   INTEGER PRIMARY KEY,
    BrandName TEXT NOT NULL
);

CREATE TABLE categories (
    CategoryID  INTEGER PRIMARY KEY,
    Name        TEXT NOT NULL,
    Description TEXT
);

CREATE TABLE providers (
    ProviderID INTEGER PRIMARY KEY,
    Name       TEXT NOT NULL
);

CREATE TABLE models (
    ModelID INTEGER PRIMARY KEY,
    Name    TEXT NOT NULL
);

CREATE TABLE products (
    ProductID   INTEGER PRIMARY KEY,
    BrandID     INTEGER,
    ModelID     INTEGER,
    CategoryID  INTEGER,
    Name        TEXT NOT NULL,
    Description TEXT,
    Image       TEXT,
    CreatedAt   INTEGER NOT NULL,
    UpdatedAt   INTEGER NOT NULL,
    UNIQUE (BrandID, ModelID),
    FOREIGN KEY (BrandID)    REFERENCES brands(BrandID),
    FOREIGN KEY (ModelID)    REFERENCES models(ModelID),
    FOREIGN KEY (CategoryID) REFERENCES categories(CategoryID)
);

CREATE TABLE listings (
    ListingID  INTEGER PRIMARY KEY,
    BrandID    INTEGER NOT NULL,
    Price      REAL NOT NULL,
    InStock    INTEGER NOT NULL,
    ScrapedAt  INTEGER NOT NULL,
    CategoryID INTEGER NOT NULL,
    ModelID    INTEGER NOT NULL,
    ProductID  INTEGER,
    FOREIGN KEY (BrandID)    REFERENCES brands(BrandID),
    FOREIGN KEY (CategoryID) REFERENCES categories(CategoryID),
    FOREIGN KEY (ModelID)    REFERENCES models(ModelID),
    FOREIGN KEY (ProductID)  REFERENCES products(ProductID)
);

CREATE TABLE product_prices (
    PriceID    INTEGER PRIMARY KEY,
    ProductID  INTEGER NOT NULL,
    ProviderID INTEGER NOT NULL,
    ListingID  INTEGER,
    Price      REAL NOT NULL,
    InStock    INTEGER NOT NULL DEFAULT 0,
    UpdatedAt  INTEGER NOT NULL,
    UNIQUE (ProductID, ProviderID),
    FOREIGN KEY (ProductID)  REFERENCES products(ProductID),
    FOREIGN KEY (ProviderID) REFERENCES providers(ProviderID),
    FOREIGN KEY (ListingID)  REFERENCES listings(ListingID)
);

CREATE TABLE listing_ids (
    source    TEXT NOT NULL,
    ref       TEXT NOT NULL,
    listingId INTEGER NOT NULL,
    PRIMARY KEY (source, ref)
);