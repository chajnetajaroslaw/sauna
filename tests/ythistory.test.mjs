import test from 'node:test'
import assert from 'node:assert/strict'
import {
  MAX_RECENT,
  emptyHistory,
  forget,
  isFavourite,
  readHistory,
  remember,
  toggleFavourite,
  ytInfo,
} from '../src/ythistory.ts'

const A = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
const B = 'https://youtu.be/9bZkp7q19f0'
const C = 'https://www.youtube.com/playlist?list=PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI'
const D = 'https://music.youtube.com/watch?v=kJQP7kiw5Fk'

test('ytInfo recognises videos and playlists and rejects other links', () => {
  assert.deepEqual(ytInfo(A), { kind: 'video', id: 'dQw4w9WgXcQ' })
  assert.deepEqual(ytInfo(B), { kind: 'video', id: '9bZkp7q19f0' })
  assert.equal(ytInfo(C)?.kind, 'playlist')
  assert.equal(ytInfo('https://example.com/watch?v=dQw4w9WgXcQ'), undefined)
  assert.equal(ytInfo('not a url'), undefined)
})

test('remember keeps the last 3 links, newest first, without duplicates', () => {
  assert.equal(MAX_RECENT, 3)
  let h = emptyHistory()
  for (const url of [A, B, C, D]) h = remember(h, url)
  assert.deepEqual(h.recent, [D, C, B])
  // Replaying an older link moves it back to the top instead of duplicating it.
  h = remember(h, B)
  assert.deepEqual(h.recent, [B, D, C])
  // The same video under a different URL counts as the same entry.
  h = remember(h, 'https://www.youtube.com/watch?v=kJQP7kiw5Fk&t=30')
  assert.equal(h.recent.length, 3)
  assert.equal(h.recent[0], 'https://www.youtube.com/watch?v=kJQP7kiw5Fk&t=30')
  // Invalid links are ignored.
  assert.deepEqual(remember(h, 'https://example.com'), h)
})

test('forget deletes one entry from recent or favourites', () => {
  let h = emptyHistory()
  for (const url of [A, B, C]) h = remember(h, url)
  h = toggleFavourite(h, A)
  h = forget(h, 'recent', 1)
  assert.deepEqual(h.recent, [C, A])
  h = forget(h, 'favourites', 0)
  assert.deepEqual(h.favourites, [])
  assert.deepEqual(forget(h, 'recent', 7), h)
})

test('favourites toggle on and off and survive falling out of recent', () => {
  let h = remember(emptyHistory(), A)
  h = toggleFavourite(h, A)
  assert.ok(isFavourite(h, A))
  for (const url of [B, C, D]) h = remember(h, url)
  assert.ok(!h.recent.includes(A))
  assert.deepEqual(h.favourites, [A])
  h = toggleFavourite(h, A)
  assert.ok(!isFavourite(h, A))
})

test('readHistory tolerates missing or corrupt storage', () => {
  assert.deepEqual(readHistory(null), emptyHistory())
  assert.deepEqual(readHistory('{oops'), emptyHistory())
  const h = readHistory(
    JSON.stringify({ recent: [A, 5, 'https://evil.example', B, C, D], favourites: [C, C] }),
  )
  assert.deepEqual(h.recent, [A, B, C])
  assert.deepEqual(h.favourites, [C])
})
