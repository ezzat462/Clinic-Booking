import { AppointmentsService } from './appointments.service';

const FUTURE_DATE = '2030-06-03';
const DOCTOR = { id: 'doc1', userId: 'doctor-user-1', verificationStatus: 'APPROVED' };

describe('AppointmentsService (mocked Prisma + availability)', () => {
  function makeService(opts: {
    doctorBusy?: any;
    patientBusy?: any;
    slots?: any[];
    appointment?: any;
  } = {}) {
    const created: any = {
      id: 'appt1',
      doctorId: 'doc1',
      patientId: 'patient1',
      date: new Date(`${FUTURE_DATE}T00:00:00.000Z`),
      startTime: '10:00',
      endTime: '10:30',
      status: 'PENDING',
    };
    const tx = {
      appointment: {
        findFirst: jest
          .fn()
          .mockResolvedValueOnce(opts.doctorBusy ?? null)
          .mockResolvedValueOnce(opts.patientBusy ?? null),
        create: jest.fn().mockResolvedValue(opts.appointment ?? created),
        findUnique: jest.fn(),
        update: jest.fn(),
        count: jest.fn(),
        findMany: jest.fn(),
      },
    };
    const prisma = {
      doctor: {
        findUnique: jest.fn().mockResolvedValue(DOCTOR),
      },
      appointment: {
        findUnique: jest.fn().mockResolvedValue(opts.appointment ?? null),
        update: jest.fn().mockImplementation(async ({ data }: any) => ({
          ...(opts.appointment ?? created),
          ...data,
        })),
      },
      $transaction: jest.fn(async (cb: any) => cb(tx)),
    } as any;
    const availability = {
      getSlots: jest.fn().mockResolvedValue({
        doctorId: 'doc1',
        date: FUTURE_DATE,
        slots: opts.slots ?? [
          { startTime: '09:00', endTime: '09:30', available: true },
          { startTime: '09:30', endTime: '10:00', available: true },
          { startTime: '10:00', endTime: '10:30', available: true },
          { startTime: '10:30', endTime: '11:00', available: true },
        ],
        tookMs: 1,
      }),
      invalidateSlots: jest.fn().mockResolvedValue(undefined),
      invalidateDoctorSlots: jest.fn().mockResolvedValue(undefined),
    } as any;
    return {
      service: new AppointmentsService(prisma, availability),
      prisma,
      tx,
      availability,
    };
  }

  it('books a free slot and returns the appointment', async () => {
    const { service, tx } = makeService();
    const result = await service.book('patient1', {
      doctorId: 'doc1',
      date: FUTURE_DATE,
      startTime: '10:00',
      reason: 'Checkup',
    });
    expect(result.id).toBe('appt1');
    expect(result.status).toBe('PENDING');
    expect(tx.appointment.create).toHaveBeenCalled();
  });

  it('rejects double-booking the same doctor at the same time', async () => {
    const { service } = makeService({ doctorBusy: { id: 'existing' } });
    await expect(
      service.book('patient1', { doctorId: 'doc1', date: FUTURE_DATE, startTime: '10:00' }),
    ).rejects.toThrow('This time slot is already booked');
  });

  it('rejects a patient booking two appointments at the same time', async () => {
    const { service } = makeService({ patientBusy: { id: 'existing' } });
    await expect(
      service.book('patient1', { doctorId: 'doc1', date: FUTURE_DATE, startTime: '10:00' }),
    ).rejects.toThrow('You already have an appointment at this time');
  });

  it('rejects booking in the past', async () => {
    const { service } = makeService();
    await expect(
      service.book('patient1', { doctorId: 'doc1', date: '2020-01-01', startTime: '10:00' }),
    ).rejects.toThrow('Cannot book an appointment in the past');
  });

  it('rejects a time outside the doctor working hours', async () => {
    const { service } = makeService();
    await expect(
      service.book('patient1', { doctorId: 'doc1', date: FUTURE_DATE, startTime: '15:00' }),
    ).rejects.toThrow('outside the doctor working hours');
  });

  it('rejects booking a slot that is already marked unavailable', async () => {
    const { service } = makeService({
      slots: [{ startTime: '10:00', endTime: '10:30', available: false }],
    });
    await expect(
      service.book('patient1', { doctorId: 'doc1', date: FUTURE_DATE, startTime: '10:00' }),
    ).rejects.toThrow('This time slot is already booked');
  });

  it('lets a patient cancel their own upcoming appointment', async () => {
    const appt = {
      id: 'appt1',
      doctorId: 'doc1',
      patientId: 'patient1',
      date: new Date(`${FUTURE_DATE}T00:00:00.000Z`),
      startTime: '10:00',
      status: 'PENDING',
    };
    const { service, prisma } = makeService({ appointment: appt });
    prisma.appointment.findUnique.mockResolvedValue(appt);
    const result = await service.cancelByPatient('patient1', 'appt1');
    expect(result.status).toBe('CANCELLED');
  });

  it('forbids a patient from cancelling someone else appointment', async () => {
    const appt = {
      id: 'appt1',
      doctorId: 'doc1',
      patientId: 'patient-other',
      date: new Date(`${FUTURE_DATE}T00:00:00.000Z`),
      startTime: '10:00',
      status: 'PENDING',
    };
    const { service, prisma } = makeService({ appointment: appt });
    prisma.appointment.findUnique.mockResolvedValue(appt);
    await expect(service.cancelByPatient('patient1', 'appt1')).rejects.toThrow(
      'You can only cancel your own appointments',
    );
  });

  it('refuses to cancel a completed appointment', async () => {
    const appt = {
      id: 'appt1',
      doctorId: 'doc1',
      patientId: 'patient1',
      date: new Date(`${FUTURE_DATE}T00:00:00.000Z`),
      startTime: '10:00',
      status: 'COMPLETED',
    };
    const { service, prisma } = makeService({ appointment: appt });
    prisma.appointment.findUnique.mockResolvedValue(appt);
    await expect(service.cancelByPatient('patient1', 'appt1')).rejects.toThrow(
      'Cannot cancel an appointment with status COMPLETED',
    );
  });

  it('refuses an invalid status transition (PENDING -> COMPLETED)', async () => {
    const appt = {
      id: 'appt1',
      doctorId: 'doc1',
      patientId: 'patient1',
      date: new Date(`${FUTURE_DATE}T00:00:00.000Z`),
      startTime: '10:00',
      status: 'PENDING',
    };
    const { service, prisma } = makeService({ appointment: appt });
    prisma.appointment.findUnique.mockResolvedValue(appt);
    await expect(
      service.updateStatus({ userId: 'admin1', role: 'ADMIN' }, 'appt1', 'COMPLETED' as any),
    ).rejects.toThrow('Cannot change status from PENDING to COMPLETED');
  });

  it('rejects booking with an unverified doctor', async () => {
    const { service, prisma } = makeService();
    prisma.doctor.findUnique.mockResolvedValueOnce({
      id: 'doc1',
      verificationStatus: 'PENDING',
    });
    await expect(
      service.book('patient1', { doctorId: 'doc1', date: FUTURE_DATE, startTime: '10:00' }),
    ).rejects.toThrow('has not been verified yet');
  });

  it('forbids a doctor from changing another doctor appointment', async () => {
    const appt = {
      id: 'appt1',
      doctorId: 'doc1',
      patientId: 'patient1',
      date: new Date(`${FUTURE_DATE}T00:00:00.000Z`),
      startTime: '10:00',
      status: 'PENDING',
    };
    const { service, prisma } = makeService({ appointment: appt });
    prisma.appointment.findUnique.mockResolvedValue(appt);
    prisma.doctor.findUnique.mockResolvedValue({ id: 'doc-other', userId: 'doctor-user-2' });
    await expect(
      service.updateStatus({ userId: 'doctor-user-2', role: 'DOCTOR' }, 'appt1', 'CONFIRMED' as any),
    ).rejects.toThrow('Doctors can only manage their own appointments');
  });
});
