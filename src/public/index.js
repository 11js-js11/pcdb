function getElement(id) {
    return document.getElementById(id);
}

function valueOr(primary, fallback) {
    if (primary === undefined || primary === null) {
        return fallback;
    }

    return primary;
}

function formatPrice(price) {
    if (!price) {
        return "-";
    }

    return "$" + Number(price).toLocaleString();
}

function priceRange(product) {
    let values = product.prices.map((entry) => entry.Price).filter((price) => price > 0);

    if (values.length === 0) {
        return "-";
    }

    let low = Math.min(...values);
    let high = Math.max(...values);

    if (low === high) {
        return formatPrice(low);
    }

    return `${formatPrice(low)} - ${formatPrice(high)}`;
}

function providerCount(n) {
    return `${n} provider${n === 1 ? "" : "s"}`;
}

function providerInitials(name) {
    let words = (name || "").trim().split(/\s+/).filter(Boolean);

    if (words[0] && words[0].toLowerCase() === "the") {
        words = words.slice(1);
    }

    if (words.length === 0) {
        return "?";
    }

    if (words[0].length <= 3) {
        return words[0].toUpperCase();
    }

    if (words.length === 1) {
        return words[0].slice(0, 2).toUpperCase();
    }

    return (words[0][0] + words[1][0]).toUpperCase();
}

const PROVIDER_ICONS = {
    "JB Hi-Fi": "jbhifi",
    "Harvey Norman": "harveynorman",
    "Centre Com": "centrecom",
    "Aftershock PC": "aftershockpc",
    "Nebula PC": "nebulapc",
    "Umart Online": "umart",
    "The Good Guys": "thegoodguys",
    "Officeworks": "officeworks",
};

function providerIcon(name) {
    return PROVIDER_ICONS[name] || null;
}

function renderProviderAvatar(name) {
    let icon = providerIcon(name);

    if (icon) {
        return `<img class="avatar" src="icons/${icon}.png" alt="${name}" title="${name}" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'avatar avatar-initial',title:this.title,textContent:'${providerInitials(name)}'}))" />`;
    }

    return `<span class="avatar avatar-initial" title="${name}">${providerInitials(name)}</span>`;
}

function renderProviderStack(product) {
    let names = product.prices.map((entry) => entry.ProviderName);
    let shown = names.slice(0, 3);

    let avatars = "";
    for (let name of shown) {
        avatars += renderProviderAvatar(name);
    }

    let more = names.length > shown.length ? `<span class="avatar-more">+${names.length - shown.length}</span>` : "";

    return `<span class="avatar-stack">${avatars}${more}</span>`;
}

function providerSearchUrl(providerName, productName) {
    let q = encodeURIComponent(productName);
    let name = (providerName || "").toLowerCase();

    if (name.includes("officeworks")){
        return `https://www.officeworks.com.au/shop/officeworks/search?q=${q}`;
    }
    if (name.includes("harvey")){
        return `https://www.harveynorman.com.au/catalogsearch/result/?q=${q}`;
    }
    if (name.includes("good guys")){
        return `https://www.thegoodguys.com.au/search?text=${q}`;
    }
    if (name.includes("jb")){
        return `https://www.jbhifi.com.au/search?query=${q}`;
    }

    return `https://www.google.com/search?q=${q}+${encodeURIComponent(providerName || "")}`;
}

function renderImage(src, className) {
    if (!src) {
        return `<div class="${className}">image unavailable</div>`;
    }
    return `<div class="${className}"><img src="${src}" alt="" loading="lazy" onerror="this.style.display='none'" /></div>`;
}

function renderProductCard(product) {
    return `
    <article class="card" role="listitem">
        ${renderImage(product.Image, "card-image")}
        <div class="card-body">
            <h3 class="card-name">${product.Name}</h3>
            <p class="card-meta">${priceRange(product)}<span class="dot" aria-hidden="true">•</span><span class="providers">${providerCount(product.provider_count)}</span>${renderProviderStack(product)}</p>
        </div>
        <button class="view-button" data-product="${product.ProductID}" aria-label="View ${product.Name}">View product</button>
    </article>`;
}

function renderProducts(data) {
    let products = data.products;
    let topProducts = products.slice(0, 300);

    let cards = "";
    for (let product of topProducts) {
        cards += renderProductCard(product);
    }

    let empty = '<span class="muted">no products match these filters</span>';

    let wrap = getElement("productsWrap");
    wrap.setAttribute("aria-busy", "false");
    wrap.innerHTML = topProducts.length
        ? `<div class="grid" role="list" aria-label="${topProducts.length} products">${cards}</div>`
        : empty;
}

function renderMeta(data) {
    let categoryOptions = '<option value="">All categories</option>';
    for (let category of data.categories) {
        categoryOptions += `<option value="${category.CategoryID}">${category.Name}</option>`;
    }
    getElement("filterCategory").innerHTML = categoryOptions;

    let brandOptions = '<option value="">All brands</option>';
    for (let brand of data.brands) {
        brandOptions += `<option value="${brand.BrandID}">${brand.BrandName}</option>`;
    }
    getElement("filterBrand").innerHTML = brandOptions;

    let providerOptions = '<option value="">All providers</option>';
    for (let provider of data.providers) {
        providerOptions += `<option value="${provider.ProviderID}">${provider.Name}</option>`;
    }
    getElement("filterProvider").innerHTML = providerOptions;
}

function renderDetail(product) {
    let sortedPrices = product.prices.slice().sort((a, b) => a.Price - b.Price);

    let rows = "";
    for (let entry of sortedPrices) {
        let url = providerSearchUrl(entry.ProviderName, product.Name);
        rows += `
        <li class="provider-row">
            <span class="provider-name">${entry.ProviderName}</span>
            <span class="provider-price">${formatPrice(entry.Price)}</span>
            <a class="provider-open" href="${url}" target="_blank" rel="noopener">Open</a>
        </li>`;
    }

    let bestUrl = sortedPrices.length
        ? providerSearchUrl(sortedPrices[0].ProviderName, product.Name)
        : "#";

    let bestButton = sortedPrices.length
        ? `<a class="best-button" href="${bestUrl}" target="_blank" rel="noopener">Open Best Provider</a>`
        : "";

    getElement("productDetail").innerHTML = `
    <div class="detail">
        ${renderImage(product.Image, "detail-image")}
        <div class="detail-body">
            <div class="detail-head">
                <div class="detail-title">
                    <h1>${product.Name}</h1>
                    <span class="detail-price">${priceRange(product)}</span>
                </div>
                ${bestButton}
            </div>
            <ul class="provider-list">${rows}</ul>
        </div>
    </div>`;
}

function showPage(name) {
    let pages = document.querySelectorAll(".page");
    for (let page of pages) {
        page.hidden = page.id !== "page-" + name;
    }

    let panel = getElement("filtersPanel");
    let home = getElement("page-home");
    let catalogue = getElement("page-catalogue");

    if (name === "catalogue") {
        catalogue.querySelector(".searchbar").after(panel);
        panel.hidden = true;
        getElement("filtersToggle").setAttribute("aria-expanded", "false");
    } else {
        home.querySelector(".home-actions").after(panel);
        panel.hidden = true;
        getElement("homeFiltersToggle").setAttribute("aria-expanded", "false");
    }
}

function setTitle(title, subtitle) {
    getElement("catalogueTitle").textContent = title;
    getElement("catalogueSubtitle").textContent = subtitle;
}

function clearCategoryNav() {
    for (let item of document.querySelectorAll(".menu-item")) {
        item.removeAttribute("aria-current");
    }
}

function currentFilters() {
    let text = getElement("filterText").value.trim();
    let category = getElement("filterCategory").value;
    let brand = getElement("filterBrand").value;
    let provider = getElement("filterProvider").value;
    let stock = getElement("filterStock").checked;
    let sort = getElement("filterSort").value;

    let params = new URLSearchParams();

    if (text) params.set("q", text);
    if (category) params.set("categoryId", category);
    if (brand) params.set("brandId", brand);
    if (provider) params.set("providerId", provider);
    if (stock) params.set("inStock", "1");

    params.set("sort", sort);

    return params;
}

async function loadMeta() {
    try {
        renderMeta(await App.getMeta());
    } catch (error) {
        if (error.offline) {
            return;
        }
        setTitle("Catalogue", "meta error: " + error.message);
    }
}

async function loadProducts() {
    try {
        renderProducts(await App.getProducts());
    } catch (error) {
        if (error.offline) {
            showOfflineNotice();
            return;
        }
        getElement("productsWrap").innerHTML = `<span class="muted">catalogue error: ${error.message}</span>`;
    }
}

function showOfflineNotice() {
    let wrap = getElement("productsWrap");
    let hasCards = wrap.querySelector(".grid") !== null;
    if (hasCards) {
        return;
    }
    wrap.setAttribute("aria-busy", "false");
    wrap.innerHTML = '<span class="muted">no connection — showing saved results when available</span>';
}

let liveMode = false;

function setLiveMode(on) {
    liveMode = on;
    for (let id of ["liveToggle", "homeLiveToggle"]) {
        getElement(id).setAttribute("aria-pressed", String(on));
    }
}

function setLiveStatus(text) {
    getElement("liveStatus").textContent = text;
    getElement("liveStatus").hidden = !text;
}

function getScrapeLimit() {
    let home = getElement("homeScrapeLimit");
    let cat = getElement("scrapeLimit");
    let input = (home && home.offsetParent !== null) ? home : (cat || home);
    let value = input ? Number(input.value) : 36;
    if (!Number.isFinite(value) || value < 0) {
        return 10;
    }
    return Math.min(Math.floor(value), 50);
}

async function liveScrape(query) {
    if (!query) {
        return;
    }

    let limit = getScrapeLimit();
    let scope = limit === 0 ? "every result" : `top ${limit} per retailer`;
    setLiveStatus(`scraping ${scope} for "${query}"…`);

    try {
        let result = await App.liveSearch(query, limit);
        let saved = result.saved ?? 0;
        let products = result.products ?? 0;
        let sources = Array.isArray(result.sources) ? result.sources : [];
        let responded = 0;
        for (let source of sources) {
            if (source.ok) {
                responded += 1;
            }
        }
        let productWord = products === 1 ? "product" : "products";
        setLiveStatus(
            `live: ${saved} listings refreshed from ${responded} retailers` +
            ` → ${products} ${productWord} in catalogue`
        );
    } catch (error) {
        setLiveStatus(`live scrape failed: ${error.message}`);
    }
}

function applyFilters() {
    if (getElement("page-home").hidden === false) {
        setTitle("Catalogue", "Filtered products");
        location.hash = "catalogue";
        showPage("catalogue");
    }
    loadProducts();
}

async function openProduct(productId) {
    showPage("product");
    shownProductId = String(productId);
    location.hash = "product/" + productId;
    getElement("productDetail").innerHTML = '<span class="muted">loading…</span>';

    try {
        renderDetail(await App.getProduct(productId));
        window.scrollTo(0, 0);
    } catch (error) {
        getElement("productDetail").innerHTML = `<span class="muted">product error: ${error.message}</span>`;
    }
}

function matchesCategory(text, name) {
    let words = name.toLowerCase().split(/\s+/);
    let lower = text.toLowerCase();

    return words.every((word) => new RegExp("\\b" + word + "s?\\b").test(lower));
}

function applyCategory(name) {
    clearCategoryNav();

    let target = getElement("filterCategory");
    let id = "";

    for (let option of target.options) {
        if (matchesCategory(option.text, name)) {
            id = option.value;
            break;
        }
    }

    target.value = id;
    setTitle(name, id ? name + " products" : "No " + name + " found");
    location.hash = "catalogue";
    showPage("catalogue");
    loadProducts();
}

function toggleFilters(button) {
    let panel = getElement("filtersPanel");
    let open = panel.hidden;
    panel.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
}

function resetFilters() {
    getElement("filterText").value = "";
    getElement("filterBrand").value = "";
    getElement("filterCategory").value = "";
    getElement("filterProvider").value = "";
    getElement("filterStock").checked = false;
    getElement("filterSort").value = "name";
    getElement("sortLabel").textContent = "Name";
    setTitle("Catalogue", "All products");
    clearCategoryNav();
    loadProducts();
}

function updateNetStatus() {
    let el = getElement("netStatus");
    if (!el) {
        return;
    }

    let online = App.isOnline();
    el.textContent = online ? "" : "offline";
    el.hidden = online;
}

function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    getElement("themeToggle").setAttribute("aria-pressed", String(theme === "dark"));
    for (let meta of document.querySelectorAll('meta[name="theme-color"]')) {
        meta.setAttribute("content", theme === "dark" ? "#121212" : "#ffffff");
    }
}

function toggleTheme() {
    let theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    localStorage.setItem("theme", theme);
    applyTheme(theme);
}

function initTheme() {
    let stored = localStorage.getItem("theme");
    let prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    applyTheme(stored || (prefersDark ? "dark" : "light"));

    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (event) => {
        if (!localStorage.getItem("theme")) {
            applyTheme(event.matches ? "dark" : "light");
        }
    });
}

let filterTimer = null;
function onFilterInput() {
    clearTimeout(filterTimer);
    filterTimer = setTimeout(loadProducts, 250);
}

for (let item of document.querySelectorAll(".menu-item")) {
    item.onclick = () => applyCategory(item.dataset.category);
}

getElement("filtersToggle").onclick = (event) => toggleFilters(event.currentTarget);
getElement("homeFiltersToggle").onclick = (event) => toggleFilters(event.currentTarget);
getElement("searchIcon").onclick = () => runSearch(getElement("filterText").value.trim());
getElement("filterReset").onclick = resetFilters;

getElement("homeSearchIcon").onclick = searchFromHome;
getElement("homeQuery").addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
        searchFromHome();
    }
});

getElement("liveToggle").onclick = () => setLiveMode(!liveMode);
getElement("homeLiveToggle").onclick = () => setLiveMode(!liveMode);

document.querySelector(".brand").onclick = (event) => {
    event.preventDefault();
    goHome();
};

getElement("filterText").addEventListener("input", onFilterInput);
getElement("filterText").addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
        loadProducts();
    }
});

getElement("filterCategory").addEventListener("change", applyFilters);
getElement("filterBrand").addEventListener("change", applyFilters);
getElement("filterProvider").addEventListener("change", applyFilters);
getElement("filterStock").addEventListener("change", applyFilters);

getElement("filterSort").addEventListener("change", () => {
    let option = getElement("filterSort").selectedOptions[0];
    getElement("sortLabel").textContent = option.textContent.replace(/ \(.*\)$/, "");
    applyFilters();
});

getElement("productsWrap").addEventListener("click", (event) => {
    let button = event.target.closest("[data-product]");
    if (button) {
        openProduct(button.dataset.product);
    }
});

window.addEventListener("online", updateNetStatus);
window.addEventListener("offline", updateNetStatus);

getElement("themeToggle").onclick = toggleTheme;

let shownProductId = null;

function goHome() {
    shownProductId = null;
    location.hash = "home";
    showPage("home");
    getElement("homeQuery").focus();
}

async function searchFromHome() {
    let text = getElement("homeQuery").value.trim();

    getElement("filterText").value = text;
    setTitle("Catalogue", text ? `Results for "${text}"` : "All products");
    location.hash = "catalogue";
    showPage("catalogue");

    await loadProducts();

    if (liveMode && text) {
        await liveScrape(text);
        await loadProducts();
    }
}

async function runSearch(text) {
    await loadProducts();

    if (liveMode && text) {
        await liveScrape(text);
        await loadProducts();
    }
}

function routeFromHash() {
    let hash = location.hash.slice(1);

    if (hash.startsWith("product/")) {
        let id = hash.slice("product/".length);
        if (id !== shownProductId) {
            openProduct(id);
        }
        return;
    }

    shownProductId = null;

    if (hash === "catalogue") {
        showPage("catalogue");
        return;
    }

    if (hash === "about") {
        showPage("about");
        return;
    }

    showPage("home");
}

window.addEventListener("hashchange", routeFromHash);

routeFromHash();
updateNetStatus();
initTheme();
App.registerServiceWorker();

loadMeta();
loadProducts();
