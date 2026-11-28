import { AvailabilityService } from './availability.service';
import { dayOfWeek } from '../common/time';

// A fixed far-future date so the "past date" logic never interferes.
const FUTURE_DATE = '2030-06-03'; // a Monday
const DOW = dayOfWeek(FUTURE_DATE);

describe('AvailabilityService (mocked Prisma + cache)', () => {
  const cache = {
    get: jest.fn().mockResolvedValue(null),
    set: jest.fn().mockResolvedValue(undefined),
    del: jest.fn().mockResolvedValue(undefined),
    delByPrefix: jest.fn().mockResolvedValue(undefined),
  } as any;

  function makeService(overrides: {
    schedules?: any[];
    booked?: any[];
    doctor?: any;
  } = {}) {
    const prisma = {
      doctor: {
        findUnique: jest.fn().mockResolvedValue(
          'doctor' in overrides ? overrides.doctor : { id: 'doc1' },
        ),
      },
      workingSchedule: {
        findMany: jest.fn().mockResolvedValue(overrides.schedules ?? []),
      },
      appointment: {
        findMany: jest.fn().mockResolvedValue(overrides.booked ?? []),
      },
    } as any;
    return { service: new AvailabilityService(prisma, cache), prisma };
  }

  it('generates 30-minute slots from a 09:00-11:00 schedule', async () => {
    const { service } = makeService({
      schedules: [{ dayOfWeek: DOW, startTime: '09:00', endTime: '11:00', slotMinutes: 30 }],
    });
    const result = await service.getSlots('doc1', FUTURE_DATE);
    expect(result.slots.map((s) => s.startTime)).toEqual(['09:00', '09:30', '10:00', '10:30']);
    expect(result.slots.map((s) => s.endTime)).toEqual(['09:30', '10:00', '10:30', '11:00']);
    expect(result.slots.every((s) => s.available)).toBe(true);
    expect(result.tookMs).toBeGreaterThanOrEqual(0);
  });

  it('marks already-booked slots as unavailable', async () => {
    const { service } = makeService({
      schedules: [{ dayOfWeek: DOW, startTime: '09:00', endTime: '11:00', slotMinutes: 30 }],
      booked: [{ startTime: '09:30' }],
    });
    const result = await service.getSlots('doc1', FUTURE_DATE);
    const byStart = Object.fromEntries(result.slots.map((s) => [s.startTime, s.available]));
    expect(byStart).toEqual({ '09:00': true, '09:30': false, '10:00': true, '10:30': true });
  });

  it('returns no slots when the doctor does not work that weekday', async () => {
    const { service } = makeService({ schedules: [] });
    const result = await service.getSlots('doc1', FUTURE_DATE);
    expect(result.slots).toEqual([]);
  });

  it('rejects a past date', async () => {
    const { service } = makeService();
    await expect(service.getSlots('doc1', '2020-01-01')).rejects.toThrow(
      'Cannot list slots for a past date',
    );
  });

  it('rejects an unknown doctor', async () => {
    const { service } = makeService({ doctor: null });
    await expect(service.getSlots('nope', FUTURE_DATE)).rejects.toThrow('Doctor not found');
  });

  it('rejects a schedule where endTime is not after startTime', async () => {
    const { service } = makeService();
    await expect(
      service.createSchedule(
        { userId: 'admin1', role: 'ADMIN' },
        'doc1',
        { dayOfWeek: DOW, startTime: '13:00', endTime: '09:00' },
      ),
    ).rejects.toThrow('endTime must be after startTime');
  });

  it('forbids a doctor from managing another doctor schedule', async () => {
    const prisma = {
      doctor: { findUnique: jest.fn().mockResolvedValue({ id: 'doc-own', userId: 'doc-user-1' }) },
      workingSchedule: { findMany: jest.fn() },
      appointment: { findMany: jest.fn() },
    } as any;
    const service = new AvailabilityService(prisma, cache);
    await expect(
      service.createSchedule(
        { userId: 'doc-user-1', role: 'DOCTOR' },
        'doc-other',
        { dayOfWeek: DOW, startTime: '09:00', endTime: '12:00' },
      ),
    ).rejects.toThrow('Doctors can only manage their own schedule');
  });
});
