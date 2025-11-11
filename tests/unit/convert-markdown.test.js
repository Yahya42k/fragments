const request = require('supertest');
const app = require('../../src/app');
const { Fragment } = require('../../src/fragment');
const hash = require('../../src/hash');

const user = 'user1@email.com';
const ownerId = hash(user);

describe('GET /v1/fragments/:id.html conversion', () => {
  test('converts markdown to HTML', async () => {
    const frag = new Fragment({ ownerId, type: 'text/markdown' });
    await frag.save();
    await frag.setData(Buffer.from('# Hello Yahya'));

    const res = await request(app).get(`/v1/fragments/${frag.id}.html`).auth(user, 'password1');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.text).toContain('<h1>Hello Yahya</h1>');
  });

  test('returns 415 for unsupported conversion', async () => {
    const frag = new Fragment({ ownerId, type: 'application/json' });
    await frag.save();
    await frag.setData(Buffer.from(JSON.stringify({ hi: 'yahya' })));

    const res = await request(app).get(`/v1/fragments/${frag.id}.html`).auth(user, 'password1');
    expect(res.status).toBe(415);
  });
});
