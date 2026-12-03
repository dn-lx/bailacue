import { createHash, createHmac } from 'node:crypto';

const encode = value => encodeURIComponent(value).replace(/[!'()*]/g, char =>
  '%' + char.charCodeAt(0).toString(16).toUpperCase());
const hex = value => Buffer.from(value).toString('hex');
const hmac = (key, value) => createHmac('sha256', key).update(value).digest();

export function r2Config(env) {
  const account = env('BAILACUE_R2_ACCOUNT_ID');
  const bucket = env('BAILACUE_R2_BUCKET');
  const accessKey = env('BAILACUE_R2_ACCESS_KEY_ID');
  const secretKey = env('BAILACUE_R2_SECRET_ACCESS_KEY');
  if (!/^[0-9a-f]{32}$/i.test(account || '') ||
      !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket || '') ||
      !accessKey || !secretKey) return null;
  return { account, bucket, accessKey, secretKey };
}

export function presignR2({ method, key, contentType = '', expires = 60, config, now = new Date() }) {
  if (!config || !['GET', 'PUT', 'HEAD'].includes(method) ||
      typeof key !== 'string' || !key || key.length > 1024 ||
      !Number.isInteger(expires) || expires < 1 || expires > 604800) {
    throw new Error('Invalid R2 signing request.');
  }
  const host = `${config.account}.r2.cloudflarestorage.com`;
  const path = '/' + encode(config.bucket) + '/' + key.split('/').map(encode).join('/');
  const amzDate = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const date = amzDate.slice(0, 8);
  const scope = `${date}/auto/s3/aws4_request`;
  const params = new URLSearchParams([
    ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
    ['X-Amz-Credential', `${config.accessKey}/${scope}`],
    ['X-Amz-Date', amzDate],
    ['X-Amz-Expires', String(expires)],
    ['X-Amz-SignedHeaders', contentType ? 'content-type;host' : 'host'],
  ]);
  const canonicalQuery = [...params.entries()]
    .map(([name, value]) => [encode(name), encode(value)])
    .sort(([a, av], [b, bv]) => a.localeCompare(b) || av.localeCompare(bv))
    .map(([name, value]) => `${name}=${value}`).join('&');
  const signedHeaders = contentType ? 'content-type;host' : 'host';
  const canonicalHeaders = contentType
    ? `content-type:${contentType.trim()}\nhost:${host}\n`
    : `host:${host}\n`;
  const canonical = [method, path, canonicalQuery, canonicalHeaders, signedHeaders, 'UNSIGNED-PAYLOAD'].join('\n');
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, createHash('sha256').update(canonical).digest('hex')].join('\n');
  const dateKey = hmac('AWS4' + config.secretKey, date);
  const regionKey = hmac(dateKey, 'auto');
  const serviceKey = hmac(regionKey, 's3');
  const signingKey = hmac(serviceKey, 'aws4_request');
  const signature = createHmac('sha256', signingKey).update(stringToSign).digest('hex');
  return `https://${host}${path}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}
