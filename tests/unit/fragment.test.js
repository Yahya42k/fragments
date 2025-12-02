// tests/unit/fragment.test.js

const { Fragment } = require('../../src/fragment');
const { readFragment, readFragmentData } = require('../../src/model/data');

describe('Fragment class using memory backend', () => {
  const ownerId = 'user1';
  const id = 'frag1';
  const fragmentMeta = {
    id,
    ownerId,
    type: 'text/plain',
    size: 5,
    created: new Date().toISOString(),
    updated: new Date().toISOString(),
  };
  const buffer = Buffer.from('hello');

  afterEach(async () => {
    // Attempt cleanup via Fragment.delete if available
    try {
      await Fragment.delete(ownerId, id);
    } catch (e) {
      // ignore if does not exist
      void e;
    }
  });

  test('constructor will generate id if missing and set default size 0', () => {
    const frag = new Fragment({ ownerId, type: 'text/plain' });
    expect(frag.ownerId).toBe(ownerId);
    expect(frag.type).toBe('text/plain');
    expect(typeof frag.id).toBe('string');
    expect(frag.size).toBe(0);
    expect(frag.created).toBeDefined();
    expect(frag.updated).toBeDefined();
  });

  test('save() and byId() should persist and retrieve fragment metadata', async () => {
    const frag = new Fragment(fragmentMeta);
    await frag.save();

    const loaded = await Fragment.byId(ownerId, frag.id);
    expect(loaded).not.toBeNull();
    expect(loaded.id).toBe(frag.id);
    expect(loaded.ownerId).toBe(ownerId);
    expect(loaded.type).toBe('text/plain');
    expect(loaded.size).toBe(frag.size);
  });

  test('setData() & getData() store raw data and update metadata size', async () => {
    const frag = new Fragment(fragmentMeta);
    await frag.save();
    await frag.setData(buffer);

    const gotBuf = await frag.getData();
    expect(Buffer.isBuffer(gotBuf)).toBe(true);
    expect(gotBuf.equals(buffer)).toBe(true);

    const reloaded = await Fragment.byId(ownerId, frag.id);
    expect(reloaded.size).toBe(buffer.length);
  });

  test('byUser(false) returns fragments list (IDs)', async () => {
    const frag = new Fragment(fragmentMeta);
    await frag.save();

    const list = await Fragment.byUser(ownerId, false);

    expect(Array.isArray(list)).toBe(true);

    // Now list contains IDs, not Fragment objects
    expect(list.includes(frag.id)).toBe(true);
  });

  test('byUser(true) returns full metadata fragment objects', async () => {
    const frag = new Fragment(fragmentMeta);
    await frag.save();

    const list = await Fragment.byUser(ownerId, true);
    expect(Array.isArray(list)).toBe(true);
    const found = list.find((f) => f.id === frag.id);
    expect(found).toBeDefined();
    expect(found.ownerId).toBe(ownerId);
    expect(found.type).toBe('text/plain');
  });

  test('delete() removes metadata and data', async () => {
    const frag = new Fragment(fragmentMeta);
    await frag.save();
    await frag.setData(buffer);

    // Check present
    const metaBefore = await readFragment(ownerId, frag.id);
    const dataBefore = await readFragmentData(ownerId, frag.id);
    expect(metaBefore).not.toBeUndefined();
    expect(Buffer.isBuffer(dataBefore)).toBe(true);

    // Delete
    await Fragment.delete(ownerId, frag.id);

    const metaAfter = await readFragment(ownerId, frag.id);
    const dataAfter = await readFragmentData(ownerId, frag.id);
    expect(metaAfter).toBeUndefined();
    expect(dataAfter).toBeUndefined();
  });

  test('mimeType, isText, formats, isSupportedType behave as expected', () => {
    const frag = new Fragment({ ownerId, type: 'text/html; charset=utf-8' });
    expect(frag.mimeType).toBe('text/html');
    expect(frag.isText).toBe(true);
    expect(Array.isArray(frag.formats)).toBe(true);
    expect(Fragment.isSupportedType('text/plain')).toBe(true);
    expect(Fragment.isSupportedType('application/unknown')).toBe(false);
  });
});
