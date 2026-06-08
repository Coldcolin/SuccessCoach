#!/usr/bin/env node
const http = require("http");
const net = require("net");
const os = require("os");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const { execSync } = require("child_process");

const CACHE_KEY_FILE = path.join(__dirname, "..", "node_modules", ".cache", "daily-coach-dev-env-key");

function envFingerprint(env) {
  return [
    `EXPO_PUBLIC_API_URL=${env.EXPO_PUBLIC_API_URL ?? ""}`,
    `EXPO_PUBLIC_DOMAIN=${env.EXPO_PUBLIC_DOMAIN ?? ""}`,
    `EXPO_PUBLIC_REPL_ID=${env.EXPO_PUBLIC_REPL_ID ?? ""}`,
  ].join("|");
}

function shouldClearCache(env) {
  const current = envFingerprint(env);
  let previous = "";
  try {
    previous = fs.readFileSync(CACHE_KEY_FILE, "utf8");
  } catch {}
  if (previous === current) return false;
  try {
    fs.mkdirSync(path.dirname(CACHE_KEY_FILE), { recursive: true });
    fs.writeFileSync(CACHE_KEY_FILE, current);
  } catch {}
  return true;
}

const proxyPort = parseInt(process.env.PORT || "8000");
const metroPort = proxyPort + 1;

function getLocalLanIp() {
  const ifaces = os.networkInterfaces();
  for (const name of Object.keys(ifaces)) {
    for (const info of ifaces[name] ?? []) {
      if (info.family === "IPv4" && !info.internal) return info.address;
    }
  }
  return "127.0.0.1";
}

function getExpoEnv() {
  const env = { ...process.env, PORT: String(metroPort) };

  if (process.env.REPLIT_EXPO_DEV_DOMAIN) {
    env.EXPO_PACKAGER_PROXY_URL = `https://${process.env.REPLIT_EXPO_DEV_DOMAIN}`;
  } else {
    delete env.EXPO_PACKAGER_PROXY_URL;
  }

  if (process.env.REPLIT_DEV_DOMAIN) {
    env.EXPO_PUBLIC_DOMAIN = process.env.REPLIT_DEV_DOMAIN;
    env.REACT_NATIVE_PACKAGER_HOSTNAME = process.env.REPLIT_DEV_DOMAIN;
  } else {
    delete env.EXPO_PUBLIC_DOMAIN;
    delete env.REACT_NATIVE_PACKAGER_HOSTNAME;
  }

  if (!env.EXPO_PUBLIC_API_URL) {
    const apiPort = process.env.API_PORT || "8080";
    const lanIp = process.env.API_HOST || getLocalLanIp();
    env.EXPO_PUBLIC_API_URL = `http://${lanIp}:${apiPort}`;
  }
  console.log(`[dev] EXPO_PUBLIC_API_URL=${env.EXPO_PUBLIC_API_URL}`);

  if (process.env.REPL_ID) {
    env.EXPO_PUBLIC_REPL_ID = process.env.REPL_ID;
  } else {
    delete env.EXPO_PUBLIC_REPL_ID;
  }

  return env;
}

function forwardRequest(req, res, targetPort) {
  const options = {
    hostname: "127.0.0.1",
    port: targetPort,
    path: req.url,
    method: req.method,
    headers: req.headers,
  };
  const proxyReq = http.request(options, (proxyRes) => {
    res.writeHead(proxyRes.statusCode, proxyRes.headers);
    proxyRes.pipe(res, { end: true });
  });
  proxyReq.on("error", () => {
    if (!res.headersSent) {
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end("<html><body><h1>Daily Success Coach is starting...</h1></body></html>");
    }
  });
  req.pipe(proxyReq, { end: true });
}

const server = http.createServer((req, res) => {
  forwardRequest(req, res, metroPort);
});

server.on("upgrade", (req, socket, head) => {
  const conn = net.connect(metroPort, "127.0.0.1", () => {
    const headers = [
      `${req.method} ${req.url} HTTP/1.1`,
      ...Object.entries(req.headers).map(([k, v]) => `${k}: ${v}`),
      "",
      "",
    ].join("\r\n");
    conn.write(headers);
    if (head && head.length) conn.write(head);
    socket.pipe(conn);
    conn.pipe(socket);
  });
  conn.on("error", () => socket.destroy());
  socket.on("error", () => conn.destroy());
});

server.listen(proxyPort, "0.0.0.0", () => {
  console.log(`[proxy] Listening on port ${proxyPort}, forwarding to Metro on ${metroPort}`);
});

const expoEnv = getExpoEnv();
const expoArgs = ["exec", "expo", "start", "--port", String(metroPort)];
if (shouldClearCache(expoEnv)) {
  console.log("[dev] EXPO_PUBLIC_* env changed since last run, clearing Metro cache");
  expoArgs.push("--clear");
}
const expo = spawn(
  "pnpm",
  expoArgs,
  { env: expoEnv, stdio: "inherit" }
);

expo.on("close", (code) => {
  console.log(`[expo] process exited with code ${code}`);
  server.close();
  process.exit(code || 0);
});

process.on("SIGTERM", () => {
  expo.kill("SIGTERM");
  server.close();
});
process.on("SIGINT", () => {
  expo.kill("SIGINT");
  server.close();
});
