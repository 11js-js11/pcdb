import express from "express";
import { SearchJB } from "../scrapers/jbhifi/search.js";
import { SearchTGG } from "../scrapers/thegoodguys/search.js";
import { SearchHN } from "../scrapers/harveynorman/search.js";
import { SearchOWProducts } from "../scrapers/officeworks/search.js";
import { saveSearchHits, saveTGGHits, saveHNHits, saveOWHits, countProductsMatching } from "../../database/db.js";

const router = express.Router();

const SOURCES = [
  { name: "jbhifi", search: SearchJB, save: saveSearchHits },
  { name: "thegoodguys", search: SearchTGG, save: saveTGGHits },
  { name: "harveynorman", search: SearchHN, save: saveHNHits },
  { name: "officeworks", search: SearchOWProducts, save: saveOWHits },
];

function getHits(result) {
  if (!result) {
    return [];
  }

  if (Array.isArray(result.hits)) {
    return result.hits;
  }

  if (Array.isArray(result.results) && Array.isArray(result.results[0]?.hits)) {
    return result.results[0].hits;
  }

  return [];
}

function getTitle(hit) {
  if (hit.title) {
    return String(hit.title);
  }

  if (hit.primary_title) {
    return String(hit.primary_title);
  }

  if (hit.name) {
    return String(hit.name);
  }

  return "";
}

function keepRelevant(hits, words) {
  let kept = [];

  for (let hit of hits) {
    let title = getTitle(hit).toLowerCase();

    if (!title) {
      continue;
    }

    for (let word of words) {
      if (title.includes(word)) {
        kept.push(hit);
        break;
      }
    }
  }

  return kept;
}

async function scrapeOne(source, query, limit) {
  let words = query.toLowerCase().split(/\s+/).filter(Boolean);

  try {
    let result = await source.search(query);
    let rawHits = getHits(result);
    let relevant = keepRelevant(rawHits, words);
    let hits = limit > 0 ? relevant.slice(0, limit) : relevant;

    let saved = 0;
    if (hits.length > 0) {
      saved = await source.save(hits);
    }

    return { source: source.name, ok: true, raw: rawHits.length, saved, error: null };
  } catch (error) {
    return { source: source.name, ok: false, raw: 0, saved: 0, error: error.message };
  }
}

router.get("/", async (req, res) => {
  let query = String(req.query.q ?? "").trim();
  if (!query) {
    return res.status(400).json({ error: "missing query param: q" });
  }

  let limit = Number(req.query.limit);
  if (limit < 0) {
    limit = 10;
  }
  if (limit > 50) {
    limit = 50;
  }

  let sources = [];
  let saved = 0;
  for (let source of SOURCES) {
    let summary = await scrapeOne(source, query, limit);
    sources.push(summary);
    saved += summary.saved;
  }

  let products = countProductsMatching(query);

  res.json({ query, limit, saved, products, sources });
});

export default router;
