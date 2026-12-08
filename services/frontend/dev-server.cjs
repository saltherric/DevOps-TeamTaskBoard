// Zero-dependency dev server: serves this folder and proxies the gateway paths,
// mirroring Caddy (the /user, /task, /notification prefix is stripped).
//   node dev-server.cjs                              -> localhost:3001/3002/3003 (docker compose)
//   GATEWAY=https://teamtaskboard.duckdns.org node dev-server.cjs   -> forward everything to a gateway
const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");

const PORT = Number(process.env.PORT || 5173);
const GATEWAY = process.env.GATEWAY;
const TARGETS = {
  "/user": process.env.USER_SERVICE_URL || "http://localhost:3001",
  "/task": process.env.TASK_SERVICE_URL || "http://localhost:3002",
  "/notification": process.env.NOTIFICATION_SERVICE_URL || "http://localhost:3003",
};
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg" };

function proxy(req, res, base, url) {
  const target = new URL(url, base);
  const lib = target.protocol === "https:" ? https : http;
  const headers = { ...req.headers, host: target.host };
  const up = lib.request(target, { method: req.method, headers }, (r) => {
    res.writeHead(r.statusCode, r.headers);
    r.pipe(res);
  });
  up.on("error", () => {
    res.writeHead(503, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "gateway unavailable (dev proxy could not reach upstream)" }));
  });
  req.pipe(up);
}

http.createServer((req, res) => {
  const prefix = Object.keys(TARGETS).find((p) => req.url === p || req.url.startsWith(p + "/") || req.url.startsWith(p + "?"));
  if (prefix) {
    if (GATEWAY) return proxy(req, res, GATEWAY, req.url);
    return proxy(req, res, TARGETS[prefix], req.url.slice(prefix.length) || "/");
  }
  const clean = decodeURIComponent(req.url.split("?")[0]);
  let file = path.join(__dirname, path.normalize(clean));
  if (!file.startsWith(__dirname) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(__dirname, "index.html");
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store" });
  fs.createReadStream(file).pipe(res);
}).listen(PORT, () => console.log(`TeamTask frontend on http://localhost:${PORT}${GATEWAY ? " -> " + GATEWAY : ""}`));
