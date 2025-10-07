// tests/unit/get.test.js
const request = require('supertest');
const app = require('../../src/app');
const hash = require('../../src/hash');

describe('GET /v1/fragments', () => {
  const user = { email: 'user1@email.com', password: 'password1' };
  const authHeader = 'Basic ' + Buffer.from(`${user.email}:${user.password}`).toString('base64');
  const userIdHash = hash(user.email);

  beforeEach(async () => {
    await request(app)
      .post('/v1/fragments')
      .set('Authorization', authHeader)
      .set('Content-Type', 'text/plain')
      .send('hello world');
  });

  test('unauthenticated requests are denied', () => request(app).get('/v1/fragments').expect(401));

  test('incorrect credentials are denied', () =>
    request(app).get('/v1/fragments').auth('invalid@email.com', 'wrong').expect(401));

  test('authenticated users get a fragments array', async () => {
    const res = await request(app).get('/v1/fragments').set('Authorization', authHeader);
    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(Array.isArray(res.body.fragments)).toBe(true);
  });

  test('authenticated users with expand=1 get full metadata', async () => {
    const res = await request(app)
      .get('/v1/fragments')
      .set('Authorization', authHeader)
      .query({ expand: '1' });
    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(Array.isArray(res.body.fragments)).toBe(true);

    const f = res.body.fragments[0];
    expect(f).toHaveProperty('id');
    expect(f).toHaveProperty('ownerId', userIdHash);
    expect(f).toHaveProperty('type');
    expect(f).toHaveProperty('size');
    expect(f).toHaveProperty('created');
    expect(f).toHaveProperty('updated');
  });
});

describe('GET /v1/fragments/:id', () => {
  const user = { email: 'user1@email.com', password: 'password1' };
  const authHeader = 'Basic ' + Buffer.from(`${user.email}:${user.password}`).toString('base64');
  let fragId;

  beforeEach(async () => {
    const res = await request(app)
      .post('/v1/fragments')
      .set('Authorization', authHeader)
      .set('Content-Type', 'text/plain')
      .send('hello GET by id');
    fragId = res.body.fragment.id;
  });

  test('unauthenticated requests are denied', () =>
    request(app).get(`/v1/fragments/${fragId}`).expect(401));

  test('incorrect credentials are denied', () =>
    request(app).get(`/v1/fragments/${fragId}`).auth('bad@email.com', 'nope').expect(401));

  test('authenticated user can fetch fragment data (text/plain)', async () => {
    const res = await request(app).get(`/v1/fragments/${fragId}`).set('Authorization', authHeader);

    expect(res.statusCode).toBe(200);

    // Header may include charset automatically: 'text/plain; charset=utf-8'
    expect(res.headers['content-type']).toMatch(/^text\/plain/);

    // For text/plain, supertest stores the body in res.text (string), not res.body
    expect(res.text).toBe('hello GET by id');
  });

  test('GET /fragments/:id returns 404 when fragment not found', async () => {
    const res = await request(app)
      .get('/v1/fragments/doesnotexist')
      .set('Authorization', authHeader);
    expect(res.statusCode).toBe(404);
    expect(res.body.status).toBe('error');
  });
});
