/**
 * Local recording HTTP/CONNECT proxy.
 *
 * - Enforces audit scope on every request URL and CONNECT host.
 * - Plain HTTP is forwarded to the target and recorded via the engine
 *   (redacted headers/bodies, capped bodies, hashes, blobs, budgets).
 * - CONNECT tunnels are allowed only in scope and recorded as metadata-only
 *   traffic (no TLS interception / no body capture).
 */
import http from "node:http"
import https from "node:https"
import net from "node:net"
import { parseTarget, normalizeIp } from "../permissions/scope.mjs"
import { ValidationError } from "../store.mjs"

const MAX_FORWARD_BODY_BYTES = 4 * 1024 * 1024

/**
 * Select the validated pinned IP from a scope decision produced by
 * `checkScopeResolved` (or `engine.checkScopeTarget`). Returns null when the
 * target was not allowed or no resolved address was validated.
 */
export function selectPinnedAddress(scopeDecision) {
  if (!scopeDecision || scopeDecision.allowed !== true) return null
  const list = Array.isArray(scopeDecision.resolvedAddresses) ? scopeDecision.resolvedAddresses : []
  for (const candidate of list) {
    const ip = normalizeIp(candidate)
    if (ip) return ip
  }
  return null
}

export function parseProxyTarget(rawTarget, options = {}) {
  const opts = typeof options === "string" ? { method: options } : options || {}
  const method = String(opts.method || "GET").toUpperCase()
  let raw = String(rawTarget || "").trim()
  if (!raw) throw new ValidationError("proxy target is required")

  if (method === "CONNECT") {
    let hostPart = raw
    let portPart = ""
    const bracket = /^\[([^\]]+)\](?::(\d{1,5}))?$/.exec(raw)
    if (bracket) {
      hostPart = `[${bracket[1]}]`
      portPart = bracket[2] || "443"
    } else {
      const idx = raw.lastIndexOf(":")
      if (idx !== -1 && /^\d{1,5}$/.test(raw.slice(idx + 1))) {
        hostPart = raw.slice(0, idx)
        portPart = raw.slice(idx + 1)
      } else {
        portPart = "443"
      }
    }
    const parsed = parseTarget(`${hostPart}:${portPart}`)
    if (!parsed || parsed.kind === "invalid" || !parsed.port) {
      throw new ValidationError(`invalid CONNECT target "${rawTarget}"`)
    }
    const hostDisplay = parsed.host.includes(":") ? `[${parsed.host}]` : parsed.host
    return {
      kind: "connect",
      host: parsed.host,
      ip: parsed.ip,
      port: parsed.port,
      authority: `${hostDisplay}:${parsed.port}`,
      url: `https://${hostDisplay}:${parsed.port}/`,
      normalized: parsed.normalized,
    }
  }

  if (raw.startsWith("/")) {
    if (!opts.hostHeader) throw new ValidationError("proxy request path requires an absolute URL or Host header")
    raw = `http://${opts.hostHeader}${raw}`
  }
  if (!raw.includes("://")) raw = `http://${raw}`
  const parsed = parseTarget(raw)
  if (!parsed || parsed.kind !== "url") {
    throw new ValidationError(`invalid proxy URL "${rawTarget}"`)
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new ValidationError(`unsupported proxy protocol ${parsed.protocol}`)
  }
  const url = new URL(parsed.normalized)
  return {
    kind: "http",
    protocol: parsed.protocol,
    host: parsed.host,
    ip: parsed.ip,
    port: parsed.port,
    path: `${url.pathname}${url.search}`,
    url: url.href,
    normalized: parsed.normalized,
  }
}

function sendJson(res, status, payload) {
  if (res.headersSent) {
    try {
      res.end()
    } catch {
      // ignore
    }
    return
  }
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
    "connection": "close",
  })
  res.end(body)
}

function readRequestBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let total = 0
    req.on("data", (chunk) => {
      total += chunk.length
      if (total > maxBytes) {
        reject(Object.assign(new Error("request body too large"), { code: "BODY_TOO_LARGE" }))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on("end", () => resolve(Buffer.concat(chunks)))
    req.on("error", reject)
  })
}

function hostForUrl(host) {
  return String(host).includes(":") ? `[${host}]` : String(host)
}

/**
 * Create a local recording proxy bound to an audit.
 * Returns `{ server, start(port?), stop() }`.
 */
export function createRecordingProxy({ engine, auditId, workerId = "proxy", proxyPort = 0, host = "127.0.0.1" } = {}) {
  if (!engine || typeof engine.checkScopeTarget !== "function" || typeof engine.recordTrafficInternal !== "function") {
    throw new ValidationError("createRecordingProxy requires a security engine instance and auditId")
  }
  if (typeof auditId !== "string" || !auditId.trim()) {
    throw new ValidationError("auditId is required for the recording proxy")
  }
  const sockets = new Set()
  const server = http.createServer()
  server.on("connection", (socket) => {
    sockets.add(socket)
    socket.on("close", () => sockets.delete(socket))
  })

  server.on("request", async (req, res) => {
    const started = Date.now()
    let target
    try {
      target = parseProxyTarget(req.url, { method: req.method, hostHeader: req.headers.host })
    } catch (error) {
      sendJson(res, 400, { error: "invalid proxy target", reason: error instanceof Error ? error.message : String(error) })
      return
    }
    if (target.kind !== "http") {
      sendJson(res, 400, { error: "invalid proxy request" })
      return
    }
    let scope
    try {
      scope = await Promise.resolve(engine.checkScopeTarget(auditId, target.url, "http"))
    } catch (error) {
      sendJson(res, 500, { error: "scope check failed", reason: error instanceof Error ? error.message : String(error) })
      return
    }
    if (!scope || !scope.allowed) {
      sendJson(res, 403, {
        error: "target outside authorized scope",
        reason: scope?.reason || "scope denied",
        normalized: scope?.normalized || target.url,
      })
      return
    }
    const pinnedIp = selectPinnedAddress(scope)
    if (!pinnedIp) {
      sendJson(res, 403, {
        error: "target outside authorized scope",
        reason: "target could not be pinned to a validated resolved address",
        normalized: scope?.normalized || target.url,
      })
      return
    }
    let reqBody
    try {
      reqBody = await readRequestBody(req, MAX_FORWARD_BODY_BYTES)
    } catch (error) {
      const status = error?.code === "BODY_TOO_LARGE" ? 413 : 400
      sendJson(res, status, { error: error instanceof Error ? error.message : "request body error" })
      return
    }

    const headers = { ...req.headers }
    delete headers["proxy-connection"]
    delete headers["proxy-authorization"]
    delete headers["connection"]
    headers.host = new URL(target.url).host

    // Connect only to the pinned, validated resolved IP; preserve the original
    // Host header (and TLS SNI/servername for HTTPS hostnames). Redirects are
    // never followed automatically: 3xx responses are forwarded verbatim.
    const requestOptions = {
      protocol: target.protocol,
      hostname: pinnedIp,
      port: target.port,
      method: req.method,
      path: target.path,
      headers,
      ...(target.protocol === "https:" && target.host && !target.ip ? { servername: target.host } : {}),
    }
    const transport = target.protocol === "https:" ? https : http
    const upstreamReq = transport.request(requestOptions, (upstreamRes) => {
      const chunks = []
      let total = 0
      let tooLarge = false
      upstreamRes.on("data", (chunk) => {
        total += chunk.length
        if (total > MAX_FORWARD_BODY_BYTES) {
          tooLarge = true
          upstreamRes.destroy()
          return
        }
        chunks.push(chunk)
      })
      upstreamRes.on("error", (error) => {
        sendJson(res, 502, { error: "upstream response error", reason: error instanceof Error ? error.message : String(error) })
      })
      upstreamRes.on("end", async () => {
        if (tooLarge) {
          sendJson(res, 502, { error: "upstream response too large to capture" })
          return
        }
        const resBody = Buffer.concat(chunks)
        try {
          await Promise.resolve(
            engine.recordTrafficInternal(auditId, {
              workerId,
              request: {
                method: req.method,
                url: target.url,
                headers: req.headers,
                body: reqBody.length ? reqBody.toString("utf8") : "",
              },
              response: {
                status: upstreamRes.statusCode || 0,
                headers: upstreamRes.headers,
                body: resBody.length ? resBody.toString("utf8") : "",
              },
              durationMs: Date.now() - started,
              source: "proxy",
              note: "forwarded via local recording proxy",
            }),
          )
        } catch (error) {
          const code = error?.code
          const status = code === "BUDGET_EXCEEDED" ? 429 : code === "SCOPE_DENIED" ? 403 : 502
          sendJson(res, status, {
            error: "traffic recording rejected",
            reason: error instanceof Error ? error.message : String(error),
          })
          return
        }
        const outHeaders = { ...upstreamRes.headers }
        delete outHeaders["transfer-encoding"]
        delete outHeaders["content-length"]
        outHeaders["content-length"] = String(resBody.length)
        outHeaders["connection"] = "close"
        res.writeHead(upstreamRes.statusCode || 502, outHeaders)
        res.end(resBody)
      })
    })
    upstreamReq.on("error", (error) => {
      sendJson(res, 502, { error: "upstream request failed", reason: error instanceof Error ? error.message : String(error) })
    })
    if (reqBody.length) upstreamReq.write(reqBody)
    upstreamReq.end()
  })

  server.on("connect", async (req, clientSocket, head) => {
    const cleanup = () => {
      try {
        clientSocket.destroy()
      } catch {
        // ignore
      }
    }
    let target
    try {
      target = parseProxyTarget(req.url, { method: "CONNECT" })
    } catch (error) {
      clientSocket.write(`HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n`)
      cleanup()
      return
    }
    let scope
    try {
      scope = await Promise.resolve(engine.checkScopeTarget(auditId, target.url, "connect"))
    } catch (error) {
      const payload = JSON.stringify({
        error: "scope check failed",
        reason: error instanceof Error ? error.message : String(error),
      })
      try {
        clientSocket.write(
          `HTTP/1.1 500 Internal Server Error\r\nContent-Type: application/json\r\nConnection: close\r\nContent-Length: ${Buffer.byteLength(payload)}\r\n\r\n${payload}`,
        )
      } catch {
        // ignore
      }
      cleanup()
      return
    }
    if (!scope || !scope.allowed) {
      const reason = scope?.reason || "scope denied"
      try {
        clientSocket.write(
          `HTTP/1.1 403 Forbidden\r\nContent-Type: application/json\r\nConnection: close\r\nContent-Length: ${Buffer.byteLength(JSON.stringify({ error: "target outside authorized scope", reason, normalized: scope?.normalized || target.url }))}\r\n\r\n${JSON.stringify({ error: "target outside authorized scope", reason, normalized: scope?.normalized || target.url })}`,
        )
      } catch {
        // ignore
      }
      cleanup()
      return
    }
    const pinnedIp = selectPinnedAddress(scope)
    if (!pinnedIp) {
      const payload = JSON.stringify({
        error: "target outside authorized scope",
        reason: "target could not be pinned to a validated resolved address",
        normalized: scope?.normalized || target.url,
      })
      try {
        clientSocket.write(
          `HTTP/1.1 403 Forbidden\r\nContent-Type: application/json\r\nConnection: close\r\nContent-Length: ${Buffer.byteLength(payload)}\r\n\r\n${payload}`,
        )
      } catch {
        // ignore
      }
      cleanup()
      return
    }
    const upstream = net.connect({ port: target.port, host: pinnedIp }, () => {
      try {
        engine.recordTrafficInternal(auditId, {
          workerId,
          request: {
            method: "CONNECT",
            url: target.url,
            headers: req.headers,
            body: "",
          },
          response: {
            status: 200,
            headers: {},
            body: "",
          },
          source: "proxy-connect",
          note: "CONNECT tunnel metadata only (no TLS interception)",
        })
      } catch (error) {
        const code = error?.code
        const status = code === "BUDGET_EXCEEDED" ? 429 : code === "SCOPE_DENIED" ? 403 : 502
        const payload = JSON.stringify({
          error: "traffic recording rejected",
          reason: error instanceof Error ? error.message : String(error),
        })
        try {
          clientSocket.write(
            `HTTP/1.1 ${status} Error\r\nContent-Type: application/json\r\nConnection: close\r\nContent-Length: ${Buffer.byteLength(payload)}\r\n\r\n${payload}`,
          )
        } catch {
          // ignore
        }
        upstream.destroy()
        cleanup()
        return
      }
      clientSocket.write("HTTP/1.1 200 Connection Established\r\n\r\n")
      if (head && head.length) upstream.write(head)
      upstream.pipe(clientSocket)
      clientSocket.pipe(upstream)
    })
    const onError = () => {
      try {
        if (!clientSocket.destroyed) clientSocket.write("HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n")
      } catch {
        // ignore
      }
      upstream.destroy()
      cleanup()
    }
    upstream.on("error", onError)
    clientSocket.on("error", () => upstream.destroy())
    sockets.add(upstream)
    sockets.add(clientSocket)
    upstream.on("close", () => sockets.delete(upstream))
    clientSocket.on("close", () => {
      sockets.delete(clientSocket)
      upstream.destroy()
    })
  })

  const start = (port = proxyPort) =>
    new Promise((resolve, reject) => {
      const onError = (error) => {
        server.off("listening", onListening)
        reject(error)
      }
      const onListening = () => {
        server.off("error", onError)
        const address = server.address()
        const boundPort = typeof address === "object" && address ? address.port : port
        resolve({
          server,
          host,
          port: boundPort,
          address: `${hostForUrl(host)}:${boundPort}`,
          url: `http://${hostForUrl(host)}:${boundPort}`,
        })
      }
      server.once("error", onError)
      server.once("listening", onListening)
      server.listen(port, host)
    })

  const stop = () =>
    new Promise((resolve) => {
      for (const socket of sockets) {
        try {
          socket.destroy()
        } catch {
          // ignore
        }
      }
      sockets.clear()
      if (!server.listening) {
        resolve()
        return
      }
      server.close(() => resolve())
      if (typeof server.closeAllConnections === "function") {
        try {
          server.closeAllConnections()
        } catch {
          // ignore
        }
      }
    })

  // Also expose a few server methods on the wrapper for convenience.
  const wrapper = {
    server,
    start,
    stop,
    listen: (...args) => server.listen(...args),
    close: (...args) => server.close(...args),
    address: () => server.address(),
    on: (...args) => {
      server.on(...args)
      return wrapper
    },
    once: (...args) => {
      server.once(...args)
      return wrapper
    },
  }
  return wrapper
}
