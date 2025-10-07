// tests/unit/post.test.js

const request = require('supertest');
const app = require('../../src/app');
//const { Fragment } = require('../../src/fragment');
const hash = require('../../src/hash');

describe('POST /v1/fragments', () => {
  const user = { email: 'user1@email.com', password: 'password1' };
  const authHeader = 'Basic ' + Buffer.from(`${user.email}:${user.password}`).toString('base64');

  test('unauthenticated requests are denied', async () => {
    const res = await request(app).post('/v1/fragments').send('data');
    expect(res.statusCode).toBe(401);
    expect(res.body.status).toBe('error');
  });

  test('authenticated user can create a text/plain fragment', async () => {
    const content = 'hello world';
    const res = await request(app)
      .post('/v1/fragments')
      .set('Authorization', authHeader)
      .set('Content-Type', 'text/plain')
      .send(content);

    expect(res.statusCode).toBe(201);

    // Location header should point to the new fragment
    expect(res.headers.location).toContain(`/v1/fragments/`);

    // Body format
    expect(res.body.status).toBe('ok');
    expect(res.body.fragment).toBeDefined();

    const frag = res.body.fragment;
    expect(frag.ownerId).toBe(hash(user.email));
    expect(frag.type).toBe('text/plain');
    expect(frag.size).toBe(Buffer.byteLength(content));

    // Created/updated fields should exist
    expect(frag.created).toBeDefined();
    expect(frag.updated).toBeDefined();
  });

  test('unsupported content type returns 415', async () => {
    const res = await request(app)
      .post('/v1/fragments')
      .set('Authorization', authHeader)
      .set('Content-Type', 'application/msword')
      .send('not allowed');

    expect(res.statusCode).toBe(415);
    expect(res.body.status).toBe('error');
  });
});
