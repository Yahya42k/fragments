const request = require('supertest');
const app = require('../../src/app');
const { Fragment } = require('../../src/fragment');
const hash = require('../../src/hash');

const user = 'user1@email.com';
const ownerId = hash(user);

describe('GET /v1/fragments/:id/info', () => {
  test('returns 401 if unauthenticated', async () => {
    const res = await request(app).get('/v1/fragments/123/info');
    expect(res.status).toBe(401);
  });

  test('returns metadata for existing fragment', async () => {
    const frag = new Fragment({ ownerId, type: 'text/plain' });
    await frag.save();
    await frag.setData(Buffer.from('Hello'));

    const res = await request(app).get(`/v1/fragments/${frag.id}/info`).auth(user, 'password1');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.fragment).toHaveProperty('id', frag.id);
  });

  test('returns 404 for non-existent fragment', async () => {
    const res = await request(app).get('/v1/fragments/doesnotexist/info').auth(user, 'password1');
    expect(res.status).toBe(404);
  });
});
