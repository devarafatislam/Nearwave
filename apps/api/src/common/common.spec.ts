import { ageOn, parseCalendarDate } from './age.js';
import { haversineMeters, snapToGrid, toPublicDistance } from './geo.js';
import { pairKey } from './pair-key.js';

describe('snapToGrid', () => {
  it('never moves a point by more than ~80 m (half the grid diagonal)', () => {
    for (let i = 0; i < 1_000; i++) {
      const point = { latitude: Math.random() * 170 - 85, longitude: Math.random() * 358 - 179 };
      const snapped = snapToGrid(point.latitude, point.longitude);
      expect(haversineMeters(point, snapped)).toBeLessThan(80);
    }
  });

  it('maps nearby exact positions onto the same stored point', () => {
    expect(snapToGrid(23.81032, 90.41221)).toEqual(snapToGrid(23.81041, 90.41239));
  });

  it('stores at most 3 decimals', () => {
    const { latitude, longitude } = snapToGrid(51.5007292, -0.1246254);
    expect(latitude.toString().split('.')[1]?.length ?? 0).toBeLessThanOrEqual(3);
    expect(longitude.toString().split('.')[1]?.length ?? 0).toBeLessThanOrEqual(3);
  });
});

describe('toPublicDistance', () => {
  it.each([
    [0, '< 1 km'],
    [999, '< 1 km'],
    [1_000, '1 km'],
    [4_400, '4 km'],
    [9_499, '9 km'],
    [12_400, '10 km'],
    [13_000, '15 km'],
    [49_000, '50 km'],
  ])('%i m → %s', (meters, label) => {
    expect(toPublicDistance(meters).label).toBe(label);
  });

  it('cannot be used to read distances more precisely than the bucket', () => {
    expect(toPublicDistance(3_600).km).toBe(toPublicDistance(4_400).km);
  });
});

describe('ageOn', () => {
  const dob = new Date(Date.UTC(2008, 5, 15)); // 15 June 2008
  it('is 17 the day before the 18th birthday', () => {
    expect(ageOn(dob, new Date(Date.UTC(2026, 5, 14)))).toBe(17);
  });
  it('is 18 on the birthday', () => {
    expect(ageOn(dob, new Date(Date.UTC(2026, 5, 15)))).toBe(18);
  });
});

describe('parseCalendarDate', () => {
  it('accepts real dates', () => {
    expect(parseCalendarDate('2000-02-29')?.toISOString()).toBe('2000-02-29T00:00:00.000Z');
  });
  it.each(['2001-02-29', '2001-13-01', '01-01-2001', '2001-1-1', ''])('rejects %s', (value) => {
    expect(parseCalendarDate(value)).toBeNull();
  });
});

describe('pairKey', () => {
  it('is the same whichever user comes first', () => {
    expect(pairKey('b', 'a')).toBe(pairKey('a', 'b'));
  });
});
