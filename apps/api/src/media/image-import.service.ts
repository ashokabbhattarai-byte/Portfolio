import { Injectable, Logger } from '@nestjs/common';
import { lookup as dnsLookup } from 'node:dns';
import { lookup } from 'node:dns/promises';
import * as http from 'node:http';
import * as https from 'node:https';
import { isIP } from 'node:net';
import { fail } from '../publishing/common';
import { MAX_IMAGE_BYTES } from './image-pipeline';

/* Fetching a URL an AI agent chose is a server-side request to an attacker-
   influenced address, so every hop is treated as hostile: scheme allow-list,
   DNS resolved and checked before connecting, redirects followed by hand with
   the same checks, and the body capped while it streams rather than after. */

const MAX_REDIRECTS = 3;
const FETCH_TIMEOUT_MS = 10_000;

/** RFC 1918 and friends, plus the cloud metadata endpoints that make SSRF
 *  worth attempting in the first place. */
function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 6) {
    const value = ip.toLowerCase();
    if (value === '::' || value === '::1') return true;
    // Unique-local (fc00::/7), link-local (fe80::/10), multicast (ff00::/8).
    if (/^f[cd]/.test(value) || /^fe[89ab]/.test(value) || /^ff/.test(value))
      return true;
    // NAT64 well-known & local prefixes (64:ff9b::/96, 64:ff9b:1::/48)
    if (value.startsWith('64:ff9b:')) return true;
    // ::ffff:a.b.c.d or ::a.b.c.d dotted-quad IPv4-mapped/compatible
    const dotted = /^::(?:ffff:)?(\d+\.\d+\.\d+\.\d+)$/.exec(value);
    if (dotted) return isPrivateAddress(dotted[1]);
    // ::ffff:xxxx:xxxx hex-form IPv4-mapped IPv6
    const hexMapped = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(value);
    if (hexMapped) {
      const hi = parseInt(hexMapped[1], 16);
      const lo = parseInt(hexMapped[2], 16);
      const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
      return isPrivateAddress(ipv4);
    }
    return false;
  }
  const parts = ip.split('.').map(Number);
  if (
    parts.length !== 4 ||
    parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)
  ) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true; // link-local + 169.254.169.254 metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // carrier-grade NAT
  if (a >= 224) return true; // multicast and reserved
  return false;
}

export interface ImportedImage {
  bytes: Buffer;
  filename: string;
  sourceUrl: string;
}

@Injectable()
export class ImageImportService {
  private readonly logger = new Logger(ImageImportService.name);

  /** Resolves the host and refuses anything that points inside the network.
   *  Returning the address lets the caller pin it, closing the DNS-rebinding
   *  window between this check and the socket actually connecting. */
  private async assertPublicHost(hostname: string): Promise<void> {
    const literal = isIP(hostname);
    if (literal) {
      if (isPrivateAddress(hostname)) {
        fail('UNSAFE_IMAGE_URL', 'That address is not publicly routable.', 400);
      }
      return;
    }
    let records: { address: string }[];
    try {
      records = await lookup(hostname, { all: true });
    } catch {
      fail('IMAGE_FETCH_FAILED', 'The image host could not be resolved.', 400);
    }
    if (
      records.length === 0 ||
      records.some((r) => isPrivateAddress(r.address))
    ) {
      fail('UNSAFE_IMAGE_URL', 'That address is not publicly routable.', 400);
    }
  }

  private parse(raw: string): URL {
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      fail('UNSAFE_IMAGE_URL', 'Provide an absolute http(s) image URL.', 400);
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      fail(
        'UNSAFE_IMAGE_URL',
        'Only http and https image URLs are supported.',
        400,
      );
    }
    if (url.username || url.password) {
      fail(
        'UNSAFE_IMAGE_URL',
        'Credentials in the image URL are not accepted.',
        400,
      );
    }
    return url;
  }

  /** Performs an HTTP(S) GET with a connect-time DNS check so the socket only
   *  connects to a verified public IP, closing the DNS-rebinding TOCTOU gap. */
  private pinnedGet(
    url: URL,
    signal: AbortSignal,
  ): Promise<{
    status: number;
    headers: http.IncomingHttpHeaders;
    bytes?: Buffer;
  }> {
    const mod = url.protocol === 'https:' ? https : http;
    return new Promise((resolve, reject) => {
      let settled = false;
      const done = (fn: () => void) => {
        if (settled) return;
        settled = true;
        fn();
      };

      const req = mod.request(
        url,
        {
          method: 'GET',
          headers: { accept: 'image/*' },
          signal,
          lookup: (hostname, options, callback) => {
            if (isIP(hostname)) {
              if (isPrivateAddress(hostname)) {
                callback(new Error('UNSAFE_IMAGE_URL'), '', 4);
                return;
              }
              callback(null, hostname, isIP(hostname));
              return;
            }
            dnsLookup(hostname, { ...options, all: true }, (err, addrs) => {
              if (err || !Array.isArray(addrs) || addrs.length === 0) {
                callback(err ?? new Error('IMAGE_FETCH_FAILED'), '', 4);
                return;
              }
              const bad = addrs.find((a) => isPrivateAddress(a.address));
              if (bad) {
                callback(new Error('UNSAFE_IMAGE_URL'), '', 4);
                return;
              }
              if (options.all) {
                (
                  callback as (
                    e: NodeJS.ErrnoException | null,
                    addresses: typeof addrs,
                  ) => void
                )(null, addrs);
              } else {
                callback(null, addrs[0].address, addrs[0].family);
              }
            });
          },
        },
        (res) => {
          const status = res.statusCode ?? 0;
          if (status >= 300 && status < 400) {
            res.resume();
            done(() => resolve({ status, headers: res.headers }));
            return;
          }
          if (status < 200 || status >= 300) {
            res.resume();
            done(() => resolve({ status, headers: res.headers }));
            return;
          }
          const declared = Number(res.headers['content-length'] ?? '');
          if (Number.isFinite(declared) && declared > MAX_IMAGE_BYTES) {
            req.destroy();
            done(() => reject(new Error('IMAGE_TOO_LARGE')));
            return;
          }
          const chunks: Buffer[] = [];
          let total = 0;
          res.on('data', (chunk: Buffer) => {
            total += chunk.byteLength;
            if (total > MAX_IMAGE_BYTES) {
              req.destroy();
              done(() => reject(new Error('IMAGE_TOO_LARGE')));
              return;
            }
            chunks.push(chunk);
          });
          res.on('end', () => {
            done(() =>
              resolve({
                status,
                headers: res.headers,
                bytes: Buffer.concat(chunks, total),
              }),
            );
          });
          res.on('error', (err) => done(() => reject(err)));
        },
      );

      req.on('error', (err) => done(() => reject(err)));
      req.end();
    });
  }

  async fetchImage(rawUrl: string): Promise<ImportedImage> {
    let url = this.parse(rawUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      for (let hop = 0; ; hop += 1) {
        await this.assertPublicHost(url.hostname);
        let response: {
          status: number;
          headers: http.IncomingHttpHeaders;
          bytes?: Buffer;
        };
        try {
          response = await this.pinnedGet(url, controller.signal);
        } catch (err) {
          const msg = err instanceof Error ? err.message : '';
          if (msg === 'UNSAFE_IMAGE_URL') {
            fail(
              'UNSAFE_IMAGE_URL',
              'That address is not publicly routable.',
              400,
            );
          }
          if (msg === 'IMAGE_TOO_LARGE') {
            fail('IMAGE_TOO_LARGE', 'That image is larger than 8 MiB.', 413);
          }
          fail('IMAGE_FETCH_FAILED', 'The image could not be downloaded.', 400);
        }

        if (response.status >= 300 && response.status < 400) {
          const locationHeader = response.headers['location'];
          const location = Array.isArray(locationHeader)
            ? locationHeader[0]
            : locationHeader;
          if (!location || hop >= MAX_REDIRECTS) {
            fail(
              'IMAGE_FETCH_FAILED',
              'The image URL redirected too many times.',
              400,
            );
          }
          /* Re-parsed and re-validated on the next pass, so a redirect into
             169.254.169.254 is rejected exactly like a direct request. */
          url = this.parse(new URL(location, url).toString());
          continue;
        }
        if (response.status < 200 || response.status >= 300) {
          fail(
            'IMAGE_FETCH_FAILED',
            `The image host returned ${response.status}.`,
            400,
          );
        }

        const rawCt = response.headers['content-type'];
        const ctHeader = Array.isArray(rawCt) ? rawCt[0] : (rawCt ?? '');
        const contentType = ctHeader.split(';')[0].trim();
        if (contentType && !contentType.startsWith('image/')) {
          fail(
            'UNSUPPORTED_FILE_TYPE',
            `Expected an image, received ${contentType}.`,
            400,
          );
        }
        const bytes = response.bytes;
        if (!bytes) {
          fail('IMAGE_FETCH_FAILED', 'The image could not be downloaded.', 400);
        }
        const name =
          decodeURIComponent(url.pathname.split('/').pop() ?? '') || 'imported';
        return {
          bytes,
          filename: name.slice(0, 200),
          sourceUrl: url.toString(),
        };
      }
    } finally {
      clearTimeout(timer);
    }
  }
}
