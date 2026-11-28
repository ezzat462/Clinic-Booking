import { DoctorsService } from './doctors.service';

// Verification flow tests (mocked Prisma): an unverified doctor is hidden
// from the public, cannot be booked, and only becomes visible after an
// admin approves their papers.

const COMPLETE_DOCTOR = {
  id: 'doc1',
  userId: 'doctor-user-1',
  licenseNumber: '12345',
  nationalId: '29801011234567',
  university: 'Cairo University',
  graduationYear: 2015,
  verificationStatus: 'PENDING',
  documents: [
    { type: 'SYNDICATE_LICENSE' },
    { type: 'DEGREE_CERTIFICATE' },
    { type: 'NATIONAL_ID' },
  ],
};

function makeService(doctorMock: any = {}) {
  const prisma = {
    doctor: {
      findUnique: jest.fn().mockResolvedValue(doctorMock.doctor ?? null),
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn(),
      update: jest.fn(),
    },
    doctorDocument: {
      findUnique: jest.fn().mockResolvedValue(doctorMock.document ?? null),
      findMany: jest.fn().mockResolvedValue(doctorMock.documents ?? []),
      upsert: jest.fn().mockResolvedValue({ id: 'doc-doc-1' }),
    },
    user: { findUnique: jest.fn().mockResolvedValue(doctorMock.user ?? null) },
    $transaction: jest.fn(async (cb: any) => cb(doctorMock.tx ?? {})),
  } as any;
  return { service: new DoctorsService(prisma), prisma };
}

describe('Doctor verification (mocked Prisma)', () => {
  it('public listing only returns APPROVED doctors', async () => {
    const { service, prisma } = makeService();
    await service.list({});
    expect(prisma.doctor.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ verificationStatus: 'APPROVED' }),
      }),
    );
  });

  it('public specialties only come from APPROVED doctors', async () => {
    const { service, prisma } = makeService();
    await service.listSpecialties();
    expect(prisma.doctor.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ verificationStatus: 'APPROVED' }),
      }),
    );
  });

  it('hides a PENDING doctor from the public doctor page', async () => {
    const { service } = makeService({
      doctor: { id: 'doc1', verificationStatus: 'PENDING' },
    });
    await expect(service.getById('doc1')).rejects.toThrow('Doctor not found');
  });

  it('shows an APPROVED doctor on the public doctor page', async () => {
    const { service } = makeService({
      doctor: { id: 'doc1', verificationStatus: 'APPROVED' },
    });
    await expect(service.getById('doc1')).resolves.toMatchObject({ id: 'doc1' });
  });

  it('refuses to submit for review while papers are missing', async () => {
    const { service } = makeService({
      doctor: {
        ...COMPLETE_DOCTOR,
        licenseNumber: null, // missing syndicate number
        documents: [{ type: 'SYNDICATE_LICENSE' }], // degree + national ID missing
      },
    });
    await expect(service.submitVerification('doctor-user-1')).rejects.toThrow(
      'Cannot submit for review yet',
    );
  });

  it('submits for review when all fields and mandatory documents are present', async () => {
    const { service, prisma } = makeService({ doctor: COMPLETE_DOCTOR });
    prisma.doctor.update.mockResolvedValue({ ...COMPLETE_DOCTOR, verificationSubmittedAt: new Date() });
    const result = await service.submitVerification('doctor-user-1');
    expect(prisma.doctor.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ verificationStatus: 'PENDING' }),
      }),
    );
    expect(result.verificationSubmittedAt).toBeDefined();
  });

  it('admin approve makes the doctor APPROVED', async () => {
    const { service, prisma } = makeService({ doctor: COMPLETE_DOCTOR });
    prisma.doctor.update.mockResolvedValue({ ...COMPLETE_DOCTOR, verificationStatus: 'APPROVED' });
    await service.reviewVerification('doc1', { status: 'APPROVED' });
    expect(prisma.doctor.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          verificationStatus: 'APPROVED',
          verificationNote: null,
        }),
      }),
    );
  });

  it('admin reject without a note is refused', async () => {
    const { service } = makeService({ doctor: COMPLETE_DOCTOR });
    await expect(
      service.reviewVerification('doc1', { status: 'REJECTED' }),
    ).rejects.toThrow('A rejection note is required');
  });

  it('admin reject with a note sets REJECTED and clears the queue entry', async () => {
    const { service, prisma } = makeService({ doctor: COMPLETE_DOCTOR });
    prisma.doctor.update.mockResolvedValue({ ...COMPLETE_DOCTOR, verificationStatus: 'REJECTED' });
    await service.reviewVerification('doc1', {
      status: 'REJECTED',
      note: 'Syndicate card photo is unreadable',
    });
    expect(prisma.doctor.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          verificationStatus: 'REJECTED',
          verificationNote: 'Syndicate card photo is unreadable',
          verificationSubmittedAt: null,
        }),
      }),
    );
  });

  it('admin review queue only lists submitted PENDING doctors, oldest first', async () => {
    const { service, prisma } = makeService();
    await service.listPendingVerifications();
    expect(prisma.doctor.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          verificationStatus: 'PENDING',
          verificationSubmittedAt: { not: null },
        },
        orderBy: { verificationSubmittedAt: 'asc' },
      }),
    );
  });

  it('document upload upserts one file per type', async () => {
    const { service, prisma } = makeService({ doctor: { id: 'doc1' } });
    await service.uploadDocument('doctor-user-1', 'NATIONAL_ID', {
      fileUrl: '/uploads/doctors/doctor-user-1/NATIONAL_ID-1.png',
      fileName: 'id.png',
    });
    expect(prisma.doctorDocument.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { doctorId_type: { doctorId: 'doc1', type: 'NATIONAL_ID' } },
      }),
    );
  });

  it('admin-created doctors are created APPROVED', async () => {
    const tx = {
      user: { create: jest.fn().mockResolvedValue({ id: 'u9', email: 'new@clinic.local', role: 'DOCTOR' }) },
      doctor: { create: jest.fn().mockResolvedValue({ id: 'doc9', verificationStatus: 'APPROVED' }) },
    };
    const { service, prisma } = makeService({ tx, user: null });
    await service.createWithUser({
      name: 'Dr. New',
      email: 'new@clinic.local',
      password: 'Password123',
      specialty: 'Cardiology',
      consultationFee: 400,
    });
    expect(tx.doctor.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ verificationStatus: 'APPROVED' }),
      }),
    );
    expect(prisma.$transaction).toHaveBeenCalled();
  });

  it('a doctor can only update their own profile', async () => {
    const { service } = makeService({
      doctor: { id: 'doc1', userId: 'doctor-user-1' },
    });
    await expect(
      service.update({ userId: 'doctor-user-2', role: 'DOCTOR' }, 'doc1', {
        bio: 'New bio',
      }),
    ).rejects.toThrow('Doctors can only update their own profile');
  });
});
