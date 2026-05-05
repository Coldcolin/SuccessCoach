#!/usr/bin/env node
const http = require("http");
const net = require("net");
const { spawn } = require("child_process");
const { execSync } = require("child_process");

const proxyPort = parseInt(process.env.PORT || "8000");
const metroPort = proxyPort + 1;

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

const env = { ...process.env, PORT: String(metroPort) };
const expo = spawn(
  "pnpm",
  ["exec", "expo", "start", "--port", String(metroPort)],
  { env, stdio: "inherit" }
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
