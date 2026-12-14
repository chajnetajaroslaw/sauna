import type { Sauna } from './model.ts'

export const activities = [
  'split',
  'load',
  'ignite',
  'steam',
  'wave',
  'swim',
  'dive',
  'bathe',
  'round',
] as const
export type Activity = (typeof activities)[number]
type Goal = { label: string; event: Activity; when?: (s: Sauna) => boolean }
type Scenario = { name: string; goals: Goal[] }

// Each activity reports a completed interaction. Goals can additionally
// inspect the thermal model without coupling the renderer to a scenario.
export const scenarios: Scenario[] = [
  { name: 'Free play', goals: [] },
  {
    name: 'Fire & ice',
    goals: [
      { label: 'Split a round outside', event: 'split' },
      { label: 'Load the sauna stove', event: 'load' },
      { label: 'Light the sauna stove', event: 'ignite' },
      { label: 'Make steam on hot stones', event: 'steam' },
      { label: 'Dive in the creek', event: 'dive' },
      {
        label: 'Bathe in a heated tub',
        event: 'bathe',
        when: (s) => s.tubWater >= 32,
      },
    ],
  },
  {
    name: 'Aufguss',
    goals: [
      {
        label: 'Pour a scented ladle on hot stones',
        event: 'steam',
        when: (s) => s.infusion > 0,
      },
      {
        label: 'Build a thick ceiling layer',
        event: 'steam',
        when: (s) => s.ceilingSteam > 1,
      },
      {
        label: 'Fan the steam down',
        event: 'wave',
        when: (s) => s.ceilingSteam + s.mist > 1,
      },
      { label: 'Cool down in the creek', event: 'swim' },
    ],
  },
]
