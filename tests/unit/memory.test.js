// tests/unit/memory.test.js

const {
  writeFragment,
  readFragment,
  writeFragmentData,
  readFragmentData,
  listFragments,
  deleteFragment,
} = require('../../src/model/data/memory');

describe('memory data functions', () => {
  const ownerId = 'user1';
  const id = 'frag1';

  // A fragment metadata object to test
  const fragment = {
    id,
    ownerId,
    type: 'text/plain',
    size: 5,
    created: new Date().toISOString(),
    updated: new Date().toISOString(),
  };

  const buffer = Buffer.from('hello');

  test('writeFragment() and readFragment() store and retrieve metadata', async () => {
    await writeFragment(fragment);
    const result = await readFragment(ownerId, id);

    expect(result).toEqual(fragment);
    expect(result.type).toBe('text/plain');
    expect(result.size).toBe(5);
  });

  test('writeFragmentData() and readFragmentData() store and retrieve buffer', async () => {
    await writeFragmentData(ownerId, id, buffer);
    const result = await readFragmentData(ownerId, id);

    expect(Buffer.isBuffer(result)).toBe(true);
    expect(result.equals(buffer)).toBe(true);
  });

  test('listFragments() returns ids when expand=false', async () => {
    await writeFragment(fragment);
    const ids = await listFragments(ownerId, false);
    expect(Array.isArray(ids)).toBe(true);
    expect(ids).toContain(fragment.id);
  });

  test('listFragments() returns full fragments when expand=true', async () => {
    await writeFragment(fragment);
    const frags = await listFragments(ownerId, true);

    expect(Array.isArray(frags)).toBe(true);
    // Since expand=true returns serialized JSON strings,
    // ensure the element is a string
    expect(typeof frags[0]).toBe('string');

    // Parse it and compare object
    const parsed = JSON.parse(frags[0]);
    expect(parsed).toEqual(fragment);
  });

  test('deleteFragment() removes both metadata and data', async () => {
    await writeFragment(fragment);
    await writeFragmentData(ownerId, id, buffer);

    // Ensure they were stored
    const metaBefore = await readFragment(ownerId, id);
    const dataBefore = await readFragmentData(ownerId, id);
    expect(metaBefore).toBeTruthy();
    expect(Buffer.isBuffer(dataBefore)).toBe(true);

    await deleteFragment(ownerId, id);

    const metaAfter = await readFragment(ownerId, id);
    const dataAfter = await readFragmentData(ownerId, id);
    expect(metaAfter).toBeUndefined();
    expect(dataAfter).toBeUndefined();
  });
});
