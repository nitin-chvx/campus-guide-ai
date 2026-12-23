import process from 'node:process';

export function getTrustProxyHops(value = process.env.TRUST_PROXY_HOPS) {
  if (!/^[1-5]$/.test(String(value ?? ''))) return 1;
  return Number(value);
}

export function maskAddress(address) {
  const value = String(address || '').trim();
  if (value.includes(':')) {
    const groups = value.split(':');
    return `${groups[0]}:${groups[1] || ''}:…`;
  }
  if (value.includes('.')) {
    const parts = value.split('.');
    return parts.length === 4 ? `${parts[0]}.${parts[1]}.x.x` : '[masked]';
  }
  return value ? '[masked]' : '';
}

export function createProxyDiagnostic() {
  return (req, _res, next) => {
    if (process.env.LOG_PROXY_CHAIN === 'true') {
      const forwarded = String(req.headers['x-forwarded-for'] || '')
        .split(',').map((entry) => entry.trim()).filter(Boolean).slice(0, 10);
      const line = {
        xForwardedFor: forwarded.map(maskAddress),
        ip: maskAddress(req.ip),
        cfConnectingIp: maskAddress(req.headers['cf-connecting-ip']),
      };
      console.log(`Proxy chain: ${JSON.stringify(line)}`);
    }
    next();
  };
}

export const proxyDiagnostic = createProxyDiagnostic();
