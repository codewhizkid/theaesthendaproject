import {createCipheriv,createDecipheriv,createHmac} from 'node:crypto';

const hexSecret = /^[a-f0-9]{64}$/;
const sharePattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

function resumeKey(key: string | undefined, token: string) {
  if (!key || !hexSecret.test(key) || !hexSecret.test(token)) throw Error('INVALID_RESUME');
  return createHmac('sha256', Buffer.from(key, 'hex')).update('guest-email-resume-v1:').update(token).digest();
}

export function sealGuestResume(key: string | undefined, token: string, shareId: string, secret: string) {
  if (!sharePattern.test(shareId) || !hexSecret.test(secret)) throw Error('INVALID_RESUME');
  const derived = resumeKey(key, token);
  const payload = Buffer.concat([Buffer.from(shareId.replaceAll('-', ''), 'hex'), Buffer.from(secret, 'hex')]);
  // Retries for one email challenge must produce the same link and send body.
  const nonce = createHmac('sha256', derived).update('nonce:').update(payload).digest().subarray(0, 12);
  const cipher = createCipheriv('aes-256-gcm', derived, nonce);
  return Buffer.concat([nonce, cipher.update(payload), cipher.final(), cipher.getAuthTag()]).toString('base64url');
}

export function openGuestResume(key: string | undefined, token: string, value: string) {
  if (!/^[A-Za-z0-9_-]{102}$/.test(value)) throw Error('INVALID_RESUME');
  const data = Buffer.from(value, 'base64url');
  const decipher = createDecipheriv('aes-256-gcm', resumeKey(key, token), data.subarray(0, 12));
  decipher.setAuthTag(data.subarray(-16));
  const payload = Buffer.concat([decipher.update(data.subarray(12, -16)), decipher.final()]);
  const id = payload.subarray(0, 16).toString('hex');
  const shareId = [id.slice(0, 8), id.slice(8, 12), id.slice(12, 16), id.slice(16, 20), id.slice(20)].join('-');
  return {shareId, secret:payload.subarray(16).toString('hex')};
}
