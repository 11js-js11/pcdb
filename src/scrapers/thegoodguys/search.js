// algolia app id
const tgg_app_id = "5H1IDVST06";
const tgg_api_key = "0c56b6d9ea5009fd4ee57856c78f9513"; // dependent on agolia store id
const tgg_index = "shopify_prdproducts";

const tgg_endpoint =
  `https://${tgg_app_id}-dsn.algolia.net/1/indexes/*/queries` +
  `?x-algolia-api-key=${tgg_api_key}&x-algolia-application-id=${tgg_app_id}`;

export async function SearchTGG(query, hitsPerPage = 36) {
  const payload = {
    requests: [{ indexName: tgg_index, query, hitsPerPage }],
  };

  const response = await fetch(tgg_endpoint, {
    headers: {
      "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:160.0) Gecko/20100101 Firefox/160.0",
      "Accept": "application/json",
      "Content-Type": "text/plain",
      "Origin": "https://www.thegoodguys.com.au",
      "Referer": "https://www.thegoodguys.com.au/",
    },
    body: JSON.stringify(payload),
    method: "POST",
  });

  if (!response.ok) {
    throw new Error(`TGG search failed: ${response.status} ${response.statusText}`);
  }

  return response.json();
}

export async function GetTGGProduct(objectID) {
  const response = await fetch(
    `https://${tgg_app_id}-dsn.algolia.net/1/indexes/*/objects` +
      `?x-algolia-api-key=${tgg_api_key}&x-algolia-application-id=${tgg_app_id}`,
    {
      headers: {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:160.0) Gecko/20100101 Firefox/160.0",
        "Accept": "application/json",
        "Content-Type": "text/plain",
        "Origin": "https://www.thegoodguys.com.au",
        "Referer": "https://www.thegoodguys.com.au/",
      },
      body: JSON.stringify({ requests: [{ indexName: tgg_index, objectID: String(objectID) }] }),
      method: "POST",
    }
  );

  if (!response.ok) {
    throw new Error(`TGG product failed: ${response.status} ${response.statusText}`);
  }

  return response.json();
}
