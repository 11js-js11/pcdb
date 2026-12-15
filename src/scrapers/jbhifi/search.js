const jb_api_key = "980e245d7d344759bfcb5f02ba91fae4"
// jbfihi api keys public and do not change

export async function SearchJB(query) {
    let payload = {
        "query": query,
        "pageSize": 36,
        "vistorId": "",
        "caller": "/search",
    }

    let response = await fetch("https://api-prod.jbhifi.com.au/OnlineSearchApi/search", {
    "credentials": "omit",
    "headers": {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:160.0) Gecko/20100101 Firefox/160.0",
        "Accept": "application/json",
        "Accept-Language": "en-US,en;q=0.9",
        "Content-Type": "application/json",
        "x-jbg-api-key": jb_api_key,
        "x-jbg-country": "AU",
        "x-jbg-company": "JBH",
        "Sec-Fetch-Dest": "empty",
        "Sec-Fetch-Mode": "cors",
        "Sec-Fetch-Site": "same-site",
        "Priority": "u=4"
    },
    "referrer": "https://www.jbhifi.com.au/",
    "body": JSON.stringify(payload),
    "method": "POST",
    "mode": "cors"
});

  if (!response.ok) {
    throw new Error(`JB Online Search failed: ${response.status} ${response.statusText}`);
  }

    return response.json()
}