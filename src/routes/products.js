import express from "express";
import { listProducts, getProduct, listBrands, listCategories, listProviders } from "../../database/db.js";

const router = express.Router();

router.get("/", (req, res) => {
  let brandId = req.query.brandId ? Number(req.query.brandId) : undefined;
  let categoryId = req.query.categoryId ? Number(req.query.categoryId) : undefined;
  let providerId = req.query.providerId ? Number(req.query.providerId) : undefined;
  let search = req.query.q ? String(req.query.q).trim() : undefined;
  let inStock = req.query.inStock === "1" || req.query.inStock === "true";
  let sort = req.query.sort ? String(req.query.sort) : undefined;

  let products = listProducts({ brandId, categoryId, providerId, search, inStock, sort });
  res.json({ count: products.length, products });
});

router.get("/meta", (req, res) => {
  res.json({
    brands: listBrands(),
    categories: listCategories(),
    providers: listProviders(),
  });
});

router.get("/:id", (req, res) => {
  let product = getProduct(Number(req.params.id));
  if (!product) {
    return res.status(404).json({
      error: "Product not found",
    });
  }

  res.json(product);
});

export default router;
