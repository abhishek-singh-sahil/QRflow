import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { startTestDatabase, resetDatabaseData, stopTestDatabase } from './helpers/testDb.js';
import { encryptSecret, decryptSecret } from '../src/utils/crypto.js';
import { escapeCsvCell } from '../src/utils/sanitize.js';

let app: any;

beforeAll(async () => {
  await startTestDatabase();
  const appMod = await import('../src/app.js');
  app = appMod.createApp();
});

afterAll(async () => {
  await stopTestDatabase();
});

beforeEach(async () => {
  await resetDatabaseData();
});

describe('Security Regression Tests (MongoDB)', () => {
  it('encrypts and decrypts OAuth tokens using AES-256-GCM and detects tampering', () => {
    const secret = 'ya29.a0AfH6SMC_sensitive_refresh_token';
    const encrypted = encryptSecret(secret);
    expect(encrypted).not.toContain(secret);
    expect(decryptSecret(encrypted)).toBe(secret);

    const tampered = encrypted.slice(0, -2) + 'xx';
    expect(() => decryptSecret(tampered)).toThrow();
  });

  it('neutralizes CSV formula injection payloads', () => {
    expect(escapeCsvCell('=CMD|"/C calc"!A0')).toBe(`"'=CMD|""/C calc""!A0"`);
    expect(escapeCsvCell('+SUM(A1:A2)')).toBe(`"'+SUM(A1:A2)"`);
    expect(escapeCsvCell('Normal guest text')).toBe(`"Normal guest text"`);
  });

  it('rejects prototype pollution payloads in JSON bodies', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":"a@b.com","password":"x","__proto__":{"polluted":true}}');
    expect(res.status).toBe(400);
  });

  it('blocks state-changing requests from disallowed browser Origins (CSRF defense)', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Origin', 'https://evil-attacker.example')
      .send({ email: 'a@b.com', password: 'Password123' });
    expect(res.status).toBe(403);
  });

  it('disables Express X-Powered-By header and reports MongoDB health', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.database).toBe('mongodb-connected');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
  });
});
