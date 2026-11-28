import { DoctorsService } from './doctors.service';

describe('DoctorsService (mocked Prisma)', () => {
  function makeService(upcomingCount = 0) {
    const prisma = {
      doctor: {
        findUnique: jest.fn().mockResolvedValue({ id: 'doc1' }),
        findMany: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn().mockResolvedValue({ id: 'doc1' }),
      },
      appointment: {
        count: jest.fn().mockResolvedValue(upcomingCount),
      },
    } as any;
    return { service: new DoctorsService(prisma), prisma };
  }

  it('refuses to delete a doctor with upcoming appointments', async () => {
    const { service } = makeService(2);
    await expect(service.remove('doc1')).rejects.toThrow(
      'Cannot delete this doctor: 2 upcoming appointment(s) still booked',
    );
  });

  it('deletes a doctor with no upcoming appointments', async () => {
    const { service } = makeService(0);
    const result = await service.remove('doc1');
    expect(result.deleted).toBe(true);
  });

  it('refuses a doctor profile for a non-doctor user', async () => {
    const prisma = {
      doctor: { findUnique: jest.fn().mockResolvedValue(null) },
      user: { findUnique: jest.fn().mockResolvedValue({ id: 'u1', role: 'PATIENT' }) },
      appointment: { count: jest.fn() },
    } as any;
    const service = new DoctorsService(prisma);
    await expect(
      service.create(
        { userId: 'admin1', role: 'ADMIN' },
        { userId: 'u1', specialty: 'Cardiology', consultationFee: 400 },
      ),
    ).rejects.toThrow('The linked user must have the DOCTOR role');
  });

  it('creates a doctor user and profile in one transaction', async () => {
    const createdUser = { id: 'u9', email: 'new@clinic.local', role: 'DOCTOR' };
    const createdDoctor = { id: 'doc9', userId: 'u9', specialty: 'Cardiology' };
    const tx = {
      user: { create: jest.fn().mockResolvedValue(createdUser) },
      doctor: { create: jest.fn().mockResolvedValue(createdDoctor) },
    };
    const prisma = {
      user: { findUnique: jest.fn().mockResolvedValue(null) },
      doctor: { findUnique: jest.fn() },
      $transaction: jest.fn(async (cb: any) => cb(tx)),
    } as any;
    const service = new DoctorsService(prisma);
    const result = await service.createWithUser({
      name: 'Dr. New',
      email: 'new@clinic.local',
      password: 'Password123',
      specialty: 'Cardiology',
      consultationFee: 400,
    });
    expect(result).toEqual(createdDoctor);
    expect(tx.user.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ role: 'DOCTOR' }) }),
    );
  });

  it('returns the logged-in doctor own profile', async () => {
    const profile = { id: 'doc1', userId: 'doctor-user-1', specialty: 'Cardiology' };
    const prisma = {
      doctor: { findUnique: jest.fn().mockResolvedValue(profile) },
    } as any;
    const service = new DoctorsService(prisma);
    await expect(service.getMyProfile('doctor-user-1')).resolves.toEqual(profile);
  });

  it('throws when a doctor account has no profile yet', async () => {
    const prisma = {
      doctor: { findUnique: jest.fn().mockResolvedValue(null) },
    } as any;
    const service = new DoctorsService(prisma);
    await expect(service.getMyProfile('doctor-user-1')).rejects.toThrow(
      'Doctor profile not found for this account',
    );
  });
});
