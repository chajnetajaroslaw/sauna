import test from 'node:test'
import assert from 'node:assert/strict'
import { rmbIntent, RMB_REACH } from '../src/intent.ts'

const base = {
  peeUnzipped: false,
  offhand: '',
  holding: '',
  smokeLung: 0,
  paneHit: false,
  paneDist: 9,
}
const cases = [
  ['clear glass zooms', {}, 'zoom'],
  ['foggy glass in reach wipes', { paneHit: true, paneDist: 1 }, 'wipe'],
  ['foggy glass at exactly reach wipes', { paneHit: true, paneDist: RMB_REACH }, 'wipe'],
  ['foggy glass too far zooms', { paneHit: true, paneDist: RMB_REACH + 0.1 }, 'zoom'],
  ['towel in hand wipes', { paneHit: true, paneDist: 1, holding: 'towel' }, 'wipe'],
  ['holding a beer on foggy glass zooms', { paneHit: true, paneDist: 1, holding: 'beer' }, 'zoom'],
  ['offhand beer beats glass', { paneHit: true, paneDist: 1, offhand: 'beer' }, 'offhand'],
  ['unzipped beats everything', { paneHit: true, paneDist: 1, peeUnzipped: true, offhand: 'beer' }, 'boost'],
  ['lit cigarette with lung exhales', { paneHit: true, paneDist: 1, holding: 'cigarette', smokeLung: 0.4 }, 'exhale'],
  ['cigarette without lung on glass zooms', { paneHit: true, paneDist: 1, holding: 'cigarette' }, 'zoom'],
  ['rmbWipe off zooms', { paneHit: true, paneDist: 1, rmbWipe: false }, 'zoom'],
  ['inactive hands zoom', { paneHit: true, paneDist: 1, active: false }, 'zoom'],
]
for (const [name, patch, want] of cases)
  test('rmbIntent: ' + name, () => assert.equal(rmbIntent({ ...base, ...patch }), want))
