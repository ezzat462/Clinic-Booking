import { ReviewsService } from './reviews.service';

describe('ReviewsService (mocked Prisma)', () => {
  function makeService(appointment: any) {
    const prisma = {
      appointment: {
        findUnique: jest.fn().mockResolvedValue(appointment),
      },
      review: {
        create: jest.fn().mockImplementation(async ({ data }: any) => ({ id: 'rev1', ...data })),
        findMany: jest.fn(),
        aggregate: jest.fn().mockResolvedValue({ _avg: { rating: 5 }, _count: { rating: 1 } }),
      },
      doctor: {
        update: jest.fn().mockResolvedValue({ id: 'doc1', rating: 5, reviewCount: 1 }),
      },
    } as any;
    return { service: new ReviewsService(prisma), prisma };
  }

  const completedAppt = {
    id: 'appt1',
    doctorId: 'doc1',
    patientId: 'patient1',
    status: 'COMPLETED',
    review: null,
  };

  it('adds a review after a completed appointment and recomputes the rating', async () => {
    const { service, prisma } = makeService(completedAppt);
    const review = await service.addReview('patient1', 'appt1', { rating: 5, comment: 'Great doctor' });
    expect(review.rating).toBe(5);
    expect(prisma.doctor.update).toHaveBeenCalledWith({
      where: { id: 'doc1' },
      data: { rating: 5, reviewCount: 1 },
    });
  });

  it('refuses to review an appointment that is not completed', async () => {
    const { service } = makeService({ ...completedAppt, status: 'PENDING' });
    await expect(
      service.addReview('patient1', 'appt1', { rating: 5 }),
    ).rejects.toThrow('You can only review a completed appointment');
  });

  it('refuses a second review for the same appointment', async () => {
    const { service } = makeService({ ...completedAppt, review: { id: 'rev0' } });
    await expect(
      service.addReview('patient1', 'appt1', { rating: 4 }),
    ).rejects.toThrow('This appointment already has a review');
  });

  it('refuses to review someone else appointment', async () => {
    const { service } = makeService(completedAppt);
    await expect(
      service.addReview('patient-other', 'appt1', { rating: 5 }),
    ).rejects.toThrow('You can only review your own appointments');
  });
});
