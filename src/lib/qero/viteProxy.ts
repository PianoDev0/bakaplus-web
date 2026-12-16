import http from 'node:http';
import https from 'node:https';
import type { Duplex } from 'node:stream';
import type { Plugin, ViteDevServer } from 'vite';

const PROXY_PREFIX = '/__qero_proxy';
const DEFAULT_TARGET = 'https://api.qero.chat';

function parseTarget(raw: string | undefined | null): URL | null {
    const clean = String(raw || DEFAULT_TARGET).trim().replace(/\/+$/, '');
    try {
        const u = new URL(clean);
        if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
        return u;
    } catch {
        return null;
    }
}

function writeSocketError(socket: Duplex, status: number, message: string) {
    try {
        if (!socket.destroyed) {
            socket.write(`HTTP/1.1 ${status} ${message}\r\nConnection: close\r\n\r\n`);
            socket.destroy();
        }
    } catch {}
}

export function qeroDevProxyPlugin(): Plugin {
    return {
        name: 'qero-dev-proxy',
        configureServer(server: ViteDevServer) {
            server.middlewares.use(PROXY_PREFIX, (req, res) => {
                const headerTarget = Array.isArray(req.headers['x-qero-target'])
                    ? req.headers['x-qero-target'][0]
                    : req.headers['x-qero-target'];
                const reqUrl = new URL(req.url || '/', 'http://localhost');
                const queryTarget = reqUrl.searchParams.get('target');
                const target = parseTarget(headerTarget || queryTarget || DEFAULT_TARGET);

                if (!target) {
                    res.statusCode = 400;
                    res.setHeader('Content-Type', 'application/json');
                    res.end(JSON.stringify({ message: 'Neplatná cílová adresa Qero serveru.' }));
                    return;
                }

                reqUrl.searchParams.delete('target');
                const upstreamPath = `${target.pathname.replace(/\/+$/, '')}${reqUrl.pathname}${reqUrl.search}`;

                const headers: http.OutgoingHttpHeaders = { ...req.headers };
                delete headers['x-qero-target'];
                delete headers['origin'];
                delete headers['referer'];
                delete headers['host'];
                headers['host'] = target.host;
                headers['origin'] = target.origin;

                const transport = target.protocol === 'https:' ? https : http;
                const upReq = transport.request(
                    {
                        protocol: target.protocol,
                        hostname: target.hostname,
                        port: target.port || (target.protocol === 'https:' ? 443 : 80),
                        method: req.method || 'GET',
                        path: upstreamPath,
                        headers
                    },
                    (upRes) => {
                        res.statusCode = upRes.statusCode || 502;
                        for (const [k, v] of Object.entries(upRes.headers)) {
                            if (v === undefined) continue;
                            const lk = k.toLowerCase();
                            if (lk.startsWith('access-control-')) continue;
                            if (lk === 'transfer-encoding' && upRes.headers['content-length']) continue;
                            res.setHeader(k, v);
                        }
                        upRes.pipe(res);
                    }
                );

                upReq.on('error', (err) => {
                    if (!res.headersSent) {
                        res.statusCode = 502;
                        res.setHeader('Content-Type', 'application/json');
                        res.end(JSON.stringify({ message: `Chyba lokální proxy: ${err.message}` }));
                    } else {
                        res.end();
                    }
                });

                req.pipe(upReq);
            });

            server.httpServer?.on('upgrade', (req, socket, head) => {
                if (!req.url || !req.url.startsWith(`${PROXY_PREFIX}/`)) return;

                const reqUrl = new URL(req.url, 'http://localhost');
                const target = parseTarget(reqUrl.searchParams.get('target') || DEFAULT_TARGET);
                if (!target) {
                    writeSocketError(socket, 400, 'Bad Target');
                    return;
                }

                reqUrl.searchParams.delete('target');
                const strippedPath = reqUrl.pathname.slice(PROXY_PREFIX.length) || '/';
                const upstreamPath = `${target.pathname.replace(/\/+$/, '')}${strippedPath}${reqUrl.search}`;

                const headers: http.OutgoingHttpHeaders = { ...req.headers };
                delete headers['origin'];
                delete headers['referer'];
                headers['host'] = target.host;
                headers['origin'] = target.origin;

                const transport = target.protocol === 'https:' ? https : http;
                const upReq = transport.request({
                    protocol: target.protocol,
                    hostname: target.hostname,
                    port: target.port || (target.protocol === 'https:' ? 443 : 80),
                    method: 'GET',
                    path: upstreamPath,
                    headers
                });

                upReq.on('upgrade', (upRes, upSocket, upHead) => {
                    let rawHeaders = `HTTP/1.1 ${upRes.statusCode || 101} ${upRes.statusMessage || 'Switching Protocols'}\r\n`;
                    for (const [k, v] of Object.entries(upRes.headers)) {
                        if (v === undefined) continue;
                        if (Array.isArray(v)) {
                            for (const item of v) rawHeaders += `${k}: ${item}\r\n`;
                        } else {
                            rawHeaders += `${k}: ${v}\r\n`;
                        }
                    }
                    rawHeaders += '\r\n';
                    socket.write(rawHeaders);
                    if (upHead && upHead.length > 0) socket.write(upHead);
                    if (head && head.length > 0) upSocket.write(head);

                    upSocket.pipe(socket);
                    socket.pipe(upSocket);

                    upSocket.on('error', () => {
                        try { socket.destroy(); } catch {}
                    });
                    socket.on('error', () => {
                        try { upSocket.destroy(); } catch {}
                    });
                });

                upReq.on('response', (upRes) => {
                    writeSocketError(socket, upRes.statusCode || 502, upRes.statusMessage || 'Upstream Rejected Upgrade');
                    upRes.resume();
                });

                upReq.on('error', () => {
                    writeSocketError(socket, 502, 'Bad Gateway');
                });

                upReq.end();
            });
        }
    };
}
