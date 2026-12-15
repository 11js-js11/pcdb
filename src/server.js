import express from "express";
import { fileURLToPath } from "node:url";
import path from "node:path";
import productsRouter from "./routes/products.js";
import liveRouter from "./routes/live.js";

const app = express()
const port = 3000

let publicPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "public/");
app.use(express.static(publicPath));

app.use("/products", productsRouter);
app.use("/live", liveRouter);

app.listen(port, () => {
  console.log(`Server is running on port ${port}`)
  console.log(`http://localhost:${port}/`)
})
