import test from 'node:test'
import assert from 'node:assert/strict'
import { Sauna, readConfig } from '../src/model.ts'
import { presets, rules } from '../src/difficulty.ts'
import {
  applyLaunchParams,
  configToPersist,
  parseLaunchParams,
  parseTimeSeconds,
} from '../src/url.ts'

test('Default URL keeps default mode and leaves config untouched', () => {
  const base = readConfig({})
  const c = { ...base }
  const launch = applyLaunchParams(c, '')
  assert.equal(launch.explore, false)
  assert.equal(launch.overridden.size, 0)
  assert.deepEqual(c, base)
  const s = new Sauna()
  s.start(c)
  assert.equal(rules(c).mustSplit, false)
  assert.ok(s.takeWood(c), 'default mode has endless wood')
})

test('Explore + cut-logs-first URL params start in Explore with empty rack and mustSplit', () => {
  for (const query of [
    '?explore=1&wood=split',
    '?explore&split',
    '?explore=true&wood=cut',
    '?mode=explore&chop=1',
    '?mode=e&logs=chop',
    '?EXPLORE=YES&CUT=TRUE',
  ]) {
    const base = readConfig({})
    const c = { ...base }
    const launch = applyLaunchParams(c, query)
    assert.equal(launch.explore, true, query)
    assert.equal(c.woodSupply, 2, query)
    assert.equal(c.difficulty, 4, query)
    assert.equal(rules(c).mustSplit, true, query)
    assert.equal(rules(c).gatherWater, false, query)
    const s = new Sauna()
    s.start(c)
    assert.equal(s.rack, 0, query)
    assert.equal(s.rounds, 10, query)
    assert.equal(s.takeWood(c), false, query)
  }
})

test('URL overrides win over saved localStorage without polluting saved defaults', () => {
  const base = readConfig({ difficulty: 0, ...presets[0], volume: 0.7 })
  const c = { ...base }
  const launch = applyLaunchParams(c, '?explore=1&wood=split')
  assert.equal(c.woodSupply, 2)
  assert.equal(c.difficulty, 4)

  // Tweaking an unrelated preference preserves the user's saved woodSupply.
  c.volume = 0.45
  const persisted = configToPersist(c, base, launch.overridden)
  assert.equal(persisted.volume, 0.45)
  assert.equal(persisted.woodSupply, 0)
  assert.equal(persisted.difficulty, 0)

  // Explicitly changing woodSupply in Settings removes it from URL overrides.
  c.woodSupply = 1
  launch.overridden.delete('woodSupply')
  launch.overridden.delete('difficulty')
  launch.overridden.delete('realistic')
  const afterEdit = configToPersist(c, base, launch.overridden)
  assert.equal(afterEdit.woodSupply, 1)
  assert.equal(afterEdit.difficulty, 4)
})

test('Difficulty preset applies before individual URL overrides', () => {
  const base = readConfig({})
  const c = { ...base }
  const launch = applyLaunchParams(c, '?explore=1&difficulty=normal&wood=split')
  assert.equal(launch.explore, true)
  assert.equal(c.woodSupply, 2)
  assert.equal(c.exposureRisk, true)
  assert.equal(c.fireRisk, true)
  assert.equal(c.waterSupply, 0)
  assert.equal(c.difficulty, 4)

  // Overriding realistic back to endless wood works too.
  const c2 = readConfig({})
  applyLaunchParams(c2, '?preset=realistic&wood=endless')
  assert.equal(c2.woodSupply, 0)
  assert.equal(c2.waterSupply, 1)
  assert.equal(c2.hunger, true)
  assert.equal(c2.realistic, false)
})

test('Explicit falsy explore and invalid params fall back cleanly', () => {
  assert.equal(parseLaunchParams('?explore=0').explore, false)
  assert.equal(parseLaunchParams('?mode=default').explore, false)
  assert.deepEqual(
    parseLaunchParams('?explore=maybe&wood=bogus&difficulty=99&level=9&season=foo'),
    { explore: false },
  )
})

test('Optional world, level and chop params apply cleanly', () => {
  const c = readConfig({})
  const launch = applyLaunchParams(
    c,
    '?explore=1&wood=split&water=gather&matches=1&hunger=1&chopDifficulty=master&chopInjury=cuts&scenario=fire&level=lodge&season=summer',
  )
  assert.equal(launch.explore, true)
  assert.equal(c.woodSupply, 2)
  assert.equal(c.waterSupply, 1)
  assert.equal(c.requireMatches, true)
  assert.equal(c.hunger, true)
  assert.equal(c.chopDifficulty, 2)
  assert.equal(c.chopInjury, 1)
  assert.equal(c.scenario, 1)
  assert.equal(c.level, 1)
  assert.equal(c.width, 6.4)
  assert.equal(c.depth, 6)
  assert.equal(c.season, 2)
  assert.equal(c.realistic, true)
})

test('YouTube URL params accept bare video IDs, playlist IDs, combined pairs and full URLs', () => {
  const vid = 'jfKfPfyJRdk'
  const list = 'PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI'

  // Bare video ID loops by default and enables compact player without polluting saved defaults.
  const base = readConfig({ compactPlayer: false })
  const c = { ...base }
  const l1 = applyLaunchParams(c, `?explore=1&wood=split&yt=${vid}`)
  assert.equal(l1.explore, true)
  assert.equal(c.woodSupply, 2)
  assert.equal(c.compactPlayer, true)
  assert.equal(l1.youtube?.kind, 'video')
  assert.equal(l1.youtube?.videoId, vid)
  assert.equal(l1.youtube?.url, `https://www.youtube.com/watch?v=${vid}`)
  assert.equal(
    l1.youtube?.embedUrl,
    `https://www.youtube-nocookie.com/embed/${vid}?playsinline=1&autoplay=1&loop=1&playlist=${vid}`,
  )
  assert.equal(configToPersist(c, base, l1.overridden).compactPlayer, false)

  // Bare playlist ID via yt= or list= or playlist=
  for (const q of [`?yt=${list}`, `?list=${list}`, `?playlist=${list}`, `?music=${list}`]) {
    const p = parseLaunchParams(q)
    assert.equal(p.youtube?.kind, 'playlist', q)
    assert.equal(p.youtube?.listId, list, q)
    assert.equal(p.youtube?.url, `https://www.youtube.com/playlist?list=${list}`, q)
    assert.equal(
      p.youtube?.embedUrl,
      `https://www.youtube-nocookie.com/embed/videoseries?list=${list}&playsinline=1&autoplay=1&loop=1`,
      q,
    )
  }

  // Video + playlist combined (including unencoded full YouTube URL with &list=...)
  for (const q of [
    `?yt=${vid}&list=${list}`,
    `?v=${vid}&playlist=${list}`,
    `?yt=https://www.youtube.com/watch?v=${vid}&list=${list}`,
    `?yt=${encodeURIComponent(`https://music.youtube.com/watch?v=${vid}&list=${list}`)}`,
  ]) {
    const p = parseLaunchParams(q)
    assert.equal(p.youtube?.kind, 'video', q)
    assert.equal(p.youtube?.videoId, vid, q)
    assert.equal(p.youtube?.listId, list, q)
    assert.equal(
      p.youtube?.embedUrl,
      `https://www.youtube-nocookie.com/embed/${vid}?list=${list}&playsinline=1&autoplay=1&loop=1`,
      q,
    )
  }

  // Start time, loop=0, and expanded video=1
  const c2 = readConfig({})
  const l2 = applyLaunchParams(c2, `?yt=https://youtu.be/${vid}?t=1m30s&loop=0&video=1`)
  assert.equal(c2.compactPlayer, false)
  assert.equal(l2.youtube?.start, 90)
  assert.equal(l2.youtube?.loop, false)
  assert.equal(
    l2.youtube?.embedUrl,
    `https://www.youtube-nocookie.com/embed/${vid}?playsinline=1&autoplay=1&start=90`,
  )
  assert.equal(parseTimeSeconds('2m5s'), 125)
  assert.equal(parseTimeSeconds('1h0m10s'), 3610)
  assert.equal(parseTimeSeconds('bad'), undefined)

  // Invalid / non-YouTube / XSS values are rejected cleanly.
  for (const bad of [
    '?yt=short',
    '?yt=https://evil.example/watch?v=jfKfPfyJRdk',
    '?yt="><script>alert(1)</script>',
    '?list=abc',
  ]) {
    assert.equal(parseLaunchParams(bad).youtube, undefined, bad)
  }
})

test('Experience presets and bodily/immunity/dev URL params apply cleanly', () => {
  const c1 = readConfig({})
  applyLaunchParams(c1, '?preset=sandbox&dev=1')
  assert.equal(c1.fireRisk, true)
  assert.equal(c1.fatalRisk, true)
  assert.equal(c1.peeEnabled, true)
  assert.equal(c1.manualVomit, true)
  assert.equal(c1.devPanel, true)

  const c2 = readConfig({})
  applyLaunchParams(c2, '?preset=clean')
  assert.equal(c2.peeEnabled, false)
  assert.equal(c2.manualVomit, false)
  assert.equal(c2.sicknessMode, 0)
  assert.equal(c2.immuneAir, true)

  const c3 = readConfig({})
  applyLaunchParams(c3, '?pee=0&puke=0&immuneSmoke=1&sickness=cough')
  assert.equal(c3.peeEnabled, false)
  assert.equal(c3.manualVomit, false)
  assert.equal(c3.immuneSmoke, true)
  assert.equal(c3.sicknessMode, 1)
})
