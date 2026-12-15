const App = {
    async fetchJson(url) {
        let response;
        try {
            response = await fetch(url);
        } catch (error) {
            let offline = new Error("offline");
            offline.offline = true;
            throw offline;
        }

        let data = await response.json();

        if (!response.ok) {
            let failure = new Error(data.error || response.statusText);
            if (response.status === 503 || data.error === "offline") {
                failure.offline = true;
            }
            throw failure;
        }

        return data;
    },

    currentFilters() {
        const text = document.getElementById("filterText").value.trim();
        const brand = document.getElementById("filterBrand").value;
        const category = document.getElementById("filterCategory").value;
        const provider = document.getElementById("filterProvider").value;
        const stock = document.getElementById("filterStock").checked;
        const sort = document.getElementById("filterSort").value;

        const params = new URLSearchParams();

        if (text) params.set("q", text);
        if (brand) params.set("brandId", brand);
        if (category) params.set("categoryId", category);
        if (provider) params.set("providerId", provider);
        if (stock) params.set("inStock", "1");

        params.set("sort", sort);
        return params;
    },

    getProducts() {
        return this.fetchJson("/products?" + this.currentFilters().toString());
    },

    getMeta() {
        return this.fetchJson("/products/meta");
    },

    getProduct(productId) {
        return this.fetchJson(`/products/${encodeURIComponent(productId)}`);
    },

    liveSearch(query, limit) {
        let url = `/live?q=${encodeURIComponent(query)}`;
        if (limit !== undefined && limit !== null && limit !== "") {
            url += `&limit=${encodeURIComponent(limit)}`;
        }
        return this.fetchJson(url);
    },

    registerServiceWorker() {
        if ("serviceWorker" in navigator) {
            navigator.serviceWorker.register("serviceWorker.js").catch(() => {});
        }
    },

    isOnline() {
        return navigator.onLine;
    }
};

window.App = App;
