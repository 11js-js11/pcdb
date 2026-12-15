const hn_base = "https://www.harveynorman.com.au/svc/sfapi/";

const hn_query = {
  searchAutoSuggest:
    "query searchAutoSuggest($search: String!) { searchAutoSuggest(search: $search) " +
    "{ products { queryID total_product productList { id name image url_key } } } }",
  getProductsMinimumDetails:
    "query getProductsMinimumDetails($filter: ProductAttributeFilterInput, $show_out_of_stock: Boolean) " +
    "{ products(filter: $filter, show_out_of_stock: $show_out_of_stock) { items { " +
    "__typename id sku url_key name hide_price " +
    "price_range { minimum_price { final_price { currency value } } } " +
    "callToAction { primary { code label } } } } }",
  products:
    "query products($filter: ProductAttributeFilterInput) { products(filter: $filter) { items { " +
    "__typename id sku name hide_price atlas_product_availability_msg " +
    "short_description { html } frontend_attributes { code name value } } } }",
};

const hn_headers = {
  "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:160.0) Gecko/20100101 Firefox/160.0",
  Accept: "*/*",
  "Content-Type": "application/json",
  "Accept-Language": "en-US,en;q=0.9",
  Referer: "https://www.harveynorman.com.au/",
};

async function hnCall(operation, variables) {
  const params = new URLSearchParams({
    query: hn_query[operation],
    variables: JSON.stringify(variables ?? {}),
  });

  const response = await fetch(`${hn_base}${operation}?${params.toString()}`, {
    headers: hn_headers,
    method: "GET",
  });

  if (!response.ok) {
    throw new Error(`Harvey Norman ${operation} failed: ${response.status} ${response.statusText}`);
  }

  const json = await response.json();
  if (json.errors) {
    throw new Error(`Harvey Norman ${operation} error: ${json.errors.map((e) => e.message).join("; ")}`);
  }
  return json;
}

const stripHtml = (html) => (html ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

function attrsByCode(item) {
  const out = {};
  for (const a of item?.frontend_attributes ?? []) {
    if (a && a.code) out[a.code] = a.value;
  }
  return out;
}


function hnInStock(minimum, rich) {
  const cta = minimum?.callToAction?.primary?.code;
  if (cta === "add_to_cart") return true;
  if (cta) return false;
  if (rich?.hide_price) return false;
  const msg = (rich?.atlas_product_availability_msg ?? "").toLowerCase();
  if (!msg) return false;
  return !/out of stock|unavailable|no longer|discontinued|enquiry/.test(msg);
}


function mergeHit(minimum, rich) {
  const attrs = attrsByCode(rich);
  const name = rich?.name || minimum?.name || "";
  const price = minimum?.price_range?.minimum_price?.final_price?.value ?? null;
  return {
    id: minimum?.id ?? rich?.id,
    sku: rich?.sku || minimum?.sku || "",
    url_key: rich?.url_key || minimum?.url_key || "",
    name,
    title: name,
    price,
    in_stock: hnInStock(minimum, rich),
    brand: attrs.def_general_brand || (name ? name.split(/\s+/)[0] : ""),
    product_type: attrs.def_system_producttype || "",
    mpn: attrs.def_general_model || "",
    gtin: attrs.barcode_gtin || "",
    colour: attrs.def_general_maincolour || "",
    description: stripHtml(rich?.short_description?.html),
    image: minimum?.thumbnail?.url || null,
    availability_msg: rich?.atlas_product_availability_msg ?? "",
  };
}

async function fetchProducts(ids) {
  const list = (ids ?? []).map(String).filter(Boolean);
  if (!list.length) return [];

  const filter = { product_id: { in: list } };

  const [minRes, richRes] = await Promise.all([
    hnCall("getProductsMinimumDetails", { filter, show_out_of_stock: true }),
    hnCall("products", { filter }),
  ]);

  const minItems = minRes?.data?.products?.items ?? [];
  const richItems = richRes?.data?.products?.items ?? [];
  const richById = new Map(richItems.map((i) => [String(i.id), i]));

  return minItems.map((m) => mergeHit(m, richById.get(String(m.id))));
}


export async function SearchHN(query) {
  const suggest = await hnCall("searchAutoSuggest", { search: query });
  const products = suggest?.data?.searchAutoSuggest?.products ?? {};
  const productList = products.productList ?? [];
  const ids = productList.map((p) => p.id);

  const hits = await fetchProducts(ids);

  const merged = hits.length
    ? hits
    : productList.map((p) => ({
        id: p.id,
        sku: String(p.id),
        url_key: (p.url_key ?? "").replace(/^\//, "").replace(/\.html$/, ""),
        name: stripHtml((p.name ?? "").replace(/__aa-highlight__/g, "").replace(/%2Faa-highlight__/g, "")),
        title: stripHtml((p.name ?? "").replace(/__aa-highlight__/g, "").replace(/%2Faa-highlight__/g, "")),
        price: null,
        in_stock: false,
        brand: "",
        product_type: "",
        gtin: "",
        colour: "",
        description: "",
        image: p.image ?? null,
        availability_msg: "",
      }));

  return { query, total: products.total_product ?? merged.length, count: merged.length, hits: merged };
}

export async function GetHNProduct(id) {
  const hits = await fetchProducts([id]);
  return hits[0] ?? null;
}
