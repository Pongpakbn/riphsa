import { describe, expect, it } from 'vitest'
import { homeUrl, homeViewFrom } from './home-view'

describe('home-view', () => {
  it('ค่าเริ่มต้นคือหน้าฝึก; view=library หรือมี panel = คลัง', () => {
    expect(homeViewFrom(null)).toBe('practice')
    expect(homeViewFrom('x')).toBe('practice')
    expect(homeViewFrom('library')).toBe('library')
    expect(homeViewFrom(null, 'compose')).toBe('library')
  })
  it('url ของแต่ละมุมมอง', () => {
    expect(homeUrl('practice')).toBe('/')
    expect(homeUrl('library')).toBe('/?view=library')
  })
})
