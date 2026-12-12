import { describe, expect, it } from 'vitest'

import { fromTo } from './pose'

describe('fromTo', () => {
  it('starts each value at the pose it comes from', () => {
    expect(fromTo({ opacity: 0 }, { opacity: 1, x: 10 })).toEqual({
      opacity: [0, 1],
      x: 10,
    })
  })

  it('starts from where keyframes in the pose it comes from come to rest', () => {
    expect(fromTo({ opacity: [0, 0.5] }, { opacity: 1 })).toEqual({
      opacity: [0.5, 1],
    })
  })

  it('keeps keyframes the target gives', () => {
    expect(fromTo({ opacity: 0 }, { opacity: [0.2, 1] })).toEqual({
      opacity: [0.2, 1],
    })
  })
})
