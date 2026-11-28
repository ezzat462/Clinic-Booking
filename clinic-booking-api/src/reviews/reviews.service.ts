import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateReviewDto } from './dto/review.dto';

/**
 * Reviews — a patient rates a doctor after a COMPLETED appointment.
 * One review per appointment (unique appointmentId), and after every
 * review the doctor's average rating is recomputed from ALL their
 * reviews and stored on the doctor row, so doctor lists can sort by
 * rating without an expensive join every time.
 */
@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  listForDoctor(doctorId: string) {
    return this.prisma.review.findMany({
      where: { doctorId },
      include: { patient: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async addReview(patientId: string, appointmentId: string, dto: CreateReviewDto) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: { review: true },
    });
    if (!appointment) throw new NotFoundException('Appointment not found');
    if (appointment.patientId !== patientId) {
      throw new ForbiddenException('You can only review your own appointments');
    }
    if (appointment.status !== 'COMPLETED') {
      throw new BadRequestException('You can only review a completed appointment');
    }
    if (appointment.review) {
      throw new BadRequestException('This appointment already has a review');
    }

    const review = await this.prisma.review.create({
      data: {
        appointmentId,
        doctorId: appointment.doctorId,
        patientId,
        rating: dto.rating,
        comment: dto.comment,
      },
    });
    await this.recomputeRating(appointment.doctorId);
    return review;
  }

  async recomputeRating(doctorId: string) {
    const agg = await this.prisma.review.aggregate({
      where: { doctorId },
      _avg: { rating: true },
      _count: { rating: true },
    });
    const rating = agg._avg.rating ?? 0;
    return this.prisma.doctor.update({
      where: { id: doctorId },
      data: { rating: Math.round(rating * 10) / 10, reviewCount: agg._count.rating },
    });
  }
}
