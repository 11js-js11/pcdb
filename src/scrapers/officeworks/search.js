// algolia app id
const ow_app_id = "K535CAAWVE";
const ow_api_key = "8a831febe0110932cfa06ff0e2024b4f"; // dependent on agolia store id
const ow_index = "prod-product-wc-bestmatch-personal";

const ow_site = "https://www.officeworks.com.au";
const ow_algolia =
  `https://${ow_app_id.toLowerCase()}-dsn.algolia.net/1/indexes/*/queries` +
  `?x-algolia-api-key=${ow_api_key}&x-algolia-application-id=${ow_app_id}`;


const ow_store = "W311";
const ow_postcode = "2000";
// office work needs a store postcode

const ow_headers = {
  "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:160.0) Gecko/20100101 Firefox/160.0",
  Accept: "application/json",
  "Accept-Language": "en-US,en;q=0.9",
  Referer: "https://www.officeworks.com.au/",
};

function chunk(arr, n) {
  const out = [];
  for (let i = 0; i < arr.length; i += n) {
    out.push(arr.slice(i, i + n));
  }
  return out;
};

function dollars(c) {
  return c == null ? null : Number(c) / 100;
}

function owInStock(avail) {
  if (!avail) return false;
  if (avail.availableInStore === true) return true;
  const dt = avail.deliveryType;
  return dt === "standard" || dt === "nextDay";
}


function mergeHit(hit, detail, avail, priceCents) {
  const crumbs = detail?.breadcrumbs ?? [];
  const leaf = crumbs.length ? crumbs[crumbs.length - 1].title : (hit.leafCategory?.[0] ?? "Uncategorized");
  return {
    id: hit.sku,                                              
    sku: hit.sku,
    mpn: detail?.manufacturerPartNumber || hit.manufacturerPartNumber || hit.sku,
    gtin: detail?.gtin || hit.gtin || "",
    brand: detail?.brand?.name || hit.brand || "",
    category: leaf,
    categoryDescription: crumbs.map((c) => c.title).join(" > "),
    title: hit.name || detail?.name || "",
    name: hit.name || detail?.name || "",
    price: dollars(priceCents ?? hit.price),
    in_stock: owInStock(avail),
    delivery_type: avail?.deliveryType ?? "",
    description: detail?.description?.longDescription || detail?.description?.shortDescription || "",
    image: hit.image ?? null,
    url: hit.seoPath ? `${ow_site}${hit.seoPath}` : null,
  };
}


export async function SearchOW(query, hitsPerPage = 24) {
  const capped = Math.max(1, Math.min(Number(hitsPerPage) || 24, 50));
  const params = new URLSearchParams({
    query,
    hitsPerPage: String(capped),
    page: "0",
  }).toString();

  const response = await fetch(ow_algolia, {
    headers: { ...ow_headers, "Content-Type": "application/json", Origin: ow_site },
    body: JSON.stringify({ requests: [{ indexName: ow_index, params }] }),
    method: "POST",
  });

  if (!response.ok) {
    throw new Error(`Officeworks search failed: ${response.status} ${response.statusText}`);
  }
  return response.json();
}


async function getProducts(skus) {
  const out = [];
  for (const group of chunk(skus, 20)) {
    const url = `${ow_site}/catalogue-app/api/products?sku=${encodeURIComponent(group.join(","))}`;
    const response = await fetch(url, { headers: ow_headers });
    if (!response.ok) {
      throw new Error(`Officeworks products failed: ${response.status} ${response.statusText}`);
    }
    out.push(...(await response.json()));
  }
  return out;
}

async function getPrices(skus) {
  const out = {};
  for (const group of chunk(skus, 20)) {
    const url = `${ow_site}/catalogue-app/api/prices/${encodeURIComponent(group.join(","))}`;
    const response = await fetch(url, { headers: ow_headers });
    if (!response.ok) {
      throw new Error(`Officeworks prices failed: ${response.status} ${response.statusText}`);
    }
    Object.assign(out, await response.json());
  }
  return out;
}

async function getAvailability(skus, { store = ow_store, postcode = ow_postcode } = {}) {
  const out = [];
  for (const group of chunk(skus, 20)) {
    const url =
      `${ow_site}/catalogue-app/api/availabilities/summary/store/${encodeURIComponent(store)}` +
      `/postcode/${encodeURIComponent(postcode)}?partNumbers=${encodeURIComponent(group.join("|"))}`;
    const response = await fetch(url, { headers: ow_headers });
    if (!response.ok) {
      throw new Error(`Officeworks availability failed: ${response.status} ${response.statusText}`);
    }
    out.push(...(await response.json()));
  }
  return out;
}

async function enrich(hits, opts) {
  if (!hits.length) return [];
  const skus = hits.map((h) => h.sku).filter(Boolean);

  const [details, availability] = await Promise.all([
    getProducts(skus).catch(() => []),
    getAvailability(skus, opts).catch(() => []),
  ]);

  const detailBySku = new Map(details.map((d) => [d.sku, d]));
  const availBySku = new Map(availability.map((a) => [a.sku, a]));

  return hits.map((h) => mergeHit(h, detailBySku.get(h.sku), availBySku.get(h.sku)));
}


export async function SearchOWProducts(query, { hitsPerPage = 24, ...opts } = {}) {
  const json = await SearchOW(query, hitsPerPage);
  const result = json.results?.[0] ?? {};
  const hits = result.hits ?? [];
  const offers = await enrich(hits, opts);
  return { query, total: result.nbHits ?? offers.length, count: offers.length, hits: offers };
}


export async function GetOWProduct(sku, opts = {}) {
  const [details, prices, availability] = await Promise.all([
    getProducts([sku]).catch(() => []),
    getPrices([sku]).catch(() => ({})),
    getAvailability([sku], opts).catch(() => []),
  ]);
  
  const detail = details[0];
  if (!detail){
    return null;
  }

  const hit = {
    sku: detail.sku,
    name: detail.name,
    brand: detail.brand?.name,
    gtin: detail.gtin,
    manufacturerPartNumber: detail.manufacturerPartNumber,
    seoPath: detail.seoPath,
  };
  const priceCents = prices?.[detail.sku]?.price ?? null;
  return mergeHit(hit, detail, availability[0], priceCents);
}
