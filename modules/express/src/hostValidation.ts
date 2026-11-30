/**
 * @prettier
 */
import * as net from 'net';
import { urlToHttpOptions } from 'url';
import express from 'express';
import debugLib from 'debug';
import { ExternalSignerConfigError } from './errors';

const debug = debugLib('bitgo:express');

// Loopback, RFC 1918 and IPv6 unique-local addresses (a subset of Node 24.21+ `net.BlockList.PRIVATE_RANGES`).
const localNetworks = new net.BlockList();
localNetworks.addSubnet('127.0.0.0', 8);
localNetworks.addAddress('::1', 'ipv6');
localNetworks.addSubnet('10.0.0.0', 8);
localNetworks.addSubnet('172.16.0.0', 12);
localNetworks.addSubnet('192.168.0.0', 16);
localNetworks.addSubnet('fc00::', 7, 'ipv6');

/**
 * Parse with the runtime's WHATWG URL parser; null if it cannot be parsed.
 * `new URL` with try/catch, because static `URL.parse` is missing on Node 22.0.
 */
function parseUrl(input: string): URL | null {
  try {
    return new URL(input);
  } catch {
    return null;
  }
}

/**
 * Parse a Host header value or allowedHosts entry. Only `hostname[:port]` is accepted:
 * null if it has userinfo, a path, a query or a fragment.
 */
function parseHost(host: string): URL | null {
  const url = parseUrl(`http://${host}`);
  return url && !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash ? url : null;
}

/**
 * Returns true if the Host header value is a loopback, private-network, single-label or explicitly allowed host.
 * Ports are ignored: `allowedHosts` entries are hostnames and match the Host header on any port.
 */
export function isAllowedHost(host: string | undefined, allowedHosts: string[], bind?: string): boolean {
  const url = host ? parseHost(host) : null;
  if (!url) {
    return false;
  }
  const { hostname } = url;
  const bare = urlToHttpOptions(url).hostname ?? hostname;
  const bindHost = bind?.toLowerCase();

  return (
    hostname === 'localhost' ||
    (bindHost !== undefined && (bindHost === hostname || bindHost === bare)) ||
    (net.isIP(bare) !== 0 && localNetworks.check(bare, net.isIPv6(bare) ? 'ipv6' : 'ipv4')) ||
    /^[a-z0-9_-]+$/.test(hostname) ||
    allowedHosts.includes(hostname)
  );
}

/**
 * Returns true if the Origin header is an explicitly allowed origin or an http(s) origin on an allowed host.
 * `allowedOrigins` entries are normalized WHATWG `URL.origin` values.
 */
export function isAllowedOrigin(
  origin: string,
  allowedHosts: string[],
  allowedOrigins: string[],
  bind?: string
): boolean {
  const url = parseUrl(origin);
  if (!url || (url.protocol !== 'http:' && url.protocol !== 'https:')) {
    return false;
  }
  return allowedOrigins.includes(url.origin) || isAllowedHost(url.host, allowedHosts, bind);
}

/**
 * Validate the Host header, and the Origin header when present, against the allowlist.
 * Requests without an Origin header (server-to-server clients) are allowed.
 * With `enforceHostValidation` a violation is rejected with HTTP 403; otherwise it is logged and allowed.
 * Throws ExternalSignerConfigError at startup if an allowlist entry cannot be parsed.
 */
export function createHostValidationMiddleware(config: {
  allowedHosts?: string[];
  allowedOrigins?: string[];
  bind?: string;
  enforceHostValidation?: boolean;
}): express.RequestHandler {
  const allowedHosts = (config.allowedHosts ?? []).map((entry) => {
    const url = parseHost(entry);
    if (!url) {
      throw new ExternalSignerConfigError(
        `Invalid allowedHosts entry ${JSON.stringify(entry)}: expected a hostname or hostname:port`
      );
    }
    return url.hostname;
  });
  const allowedOrigins = (config.allowedOrigins ?? []).map((entry) => {
    const url = parseUrl(entry);
    if (!url || (url.protocol !== 'http:' && url.protocol !== 'https:')) {
      throw new ExternalSignerConfigError(
        `Invalid allowedOrigins entry ${JSON.stringify(
          entry
        )}: expected an http(s) origin such as https://ops.example.com`
      );
    }
    return url.origin;
  });
  const { bind, enforceHostValidation } = config;

  return function validateHostAndOrigin(req, res, next) {
    const host = req.headers.host;
    const origin = req.headers.origin;
    const violations: string[] = [];
    if (!isAllowedHost(host, allowedHosts, bind)) {
      violations.push('Host');
    }
    if (origin !== undefined && !isAllowedOrigin(origin, allowedHosts, allowedOrigins, bind)) {
      violations.push('Origin');
    }
    if (violations.length === 0) {
      next();
      return;
    }
    if (enforceHostValidation) {
      debug('rejected request with Host %s Origin %s', host, origin);
      res.status(403).json({ error: `Forbidden: ${violations[0]} header not allowed` });
    } else {
      for (const header of violations) {
        console.warn(
          `[SECURITY WARNING] Request ${header} is not allowlisted: ${JSON.stringify(
            header === 'Host' ? host : origin
          )} ` +
            `(${req.method} ${req.path}). The request is allowed because host validation is not enforced. ` +
            'Add trusted values via --allowedHosts/BITGO_ALLOWED_HOSTS or --allowedOrigins/BITGO_ALLOWED_ORIGINS, ' +
            'and set --enforceHostValidation or BITGO_ENFORCE_HOST_VALIDATION=true to reject with 403.'
        );
      }
      next();
    }
  };
}
