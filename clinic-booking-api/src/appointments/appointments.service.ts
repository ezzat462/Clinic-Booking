import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AppointmentStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AvailabilityService } from '../availability/availability.service';
import {
  isPastDate,
  isToday,
  nowTimeString,
  parseDate,
} from '../common/time';
import { BookAppointmentDto, ListAppointmentsDto } from './dto/appointment.dto';

const appointmentInclude = {
  doctor: {
    include: { user: { select: { id: true, name: true, email: true } } },
  },
  patient: { select: { id: true, name: true, email: true, phone: true } },
  review: true,
};

/**
 * Appointments — the double-booking module.
 *
 * Booking is protected on THREE levels, because each one alone is not
 * enough:
 *   1. Slot check: the requested startTime must be a real generated slot
 *      for that doctor on that day (inside working hours, right length,
 *      not in the past).
 *   2. Transaction re-check: inside one prisma.$transaction we look for
 *      an existing non-cancelled appointment for the doctor AND for the
 *      patient at the same date+time, and refuse (409) if either exists.
 *      The re-check inside the transaction is what makes two requests
 *      racing each other safe — both see the same committed state.
 *   3. Database unique constraints (doctorId, date, startTime) and
 *      (patientId, date, startTime) in the schema: the last line of
 *      defence. If a race ever slips past level 2, Postgres refuses the
 *      write (P2002) and we turn it into a 409.
 */
@Injectable()
export class AppointmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly availability: AvailabilityService,
  ) {}

  async book(patientId: string, dto: BookAppointmentDto) {
    const started = Date.now();
    if (isPastDate(dto.date)) {
      throw new BadRequestException('Cannot book an appointment in the past');
    }
    if (isToday(dto.date) && dto.startTime <= nowTimeString()) {
      throw new BadRequestException('Cannot book a time slot that has already passed today');
    }

    const doctor = await this.prisma.doctor.findUnique({ where: { id: dto.doctorId } });
    if (!doctor) throw new NotFoundException('Doctor not found');
    // Only verified doctors take bookings — a PENDING or REJECTED doctor
    // is invisible in listings, and this is the backstop if someone calls
    // the endpoint directly with their id.
    if (doctor.verificationStatus !== 'APPROVED') {
      throw new ForbiddenException('This doctor has not been verified yet');
    }

    // Level 1 — the slot must really exist in the doctor's schedule.
    const slots = await this.availability.getSlots(dto.doctorId, dto.date);
    const slot = slots.slots.find((s) => s.startTime === dto.startTime);
    if (!slot) {
      throw new BadRequestException('This time is outside the doctor working hours');
    }
    if (!slot.available) {
      throw new ConflictException('This time slot is already booked');
    }
    const endTime = slot.endTime;
    const date = parseDate(dto.date);

    try {
      const appointment = await this.prisma.$transaction(async (tx) => {
        // Level 2 — re-check inside the transaction.
        const doctorBusy = await tx.appointment.findFirst({
          where: {
            doctorId: dto.doctorId,
            date,
            startTime: dto.startTime,
            status: { not: 'CANCELLED' },
          },
        });
        if (doctorBusy) {
          throw new ConflictException('This time slot is already booked');
        }
        const patientBusy = await tx.appointment.findFirst({
          where: {
            patientId,
            date,
            startTime: dto.startTime,
            status: { not: 'CANCELLED' },
          },
        });
        if (patientBusy) {
          throw new ConflictException('You already have an appointment at this time');
        }

        return tx.appointment.create({
          data: {
            doctorId: dto.doctorId,
            patientId,
            date,
            startTime: dto.startTime,
            endTime,
            status: 'PENDING',
            reason: dto.reason,
          },
          include: appointmentInclude,
        });
      });

      await this.availability.invalidateSlots(dto.doctorId, dto.date);
      return { ...appointment, tookMs: Date.now() - started };
    } catch (err: any) {
      // Level 3 — the unique constraint caught a race the checks missed.
      if (err?.code === 'P2002') {
        throw new ConflictException('This time slot is already booked');
      }
      throw err;
    }
  }

  async list(
    viewer: { userId: string; role: string },
    dto: ListAppointmentsDto,
  ) {
    const started = Date.now();
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const where: any = {};

    // Role scoping: a patient sees only their own appointments, a doctor
    // only theirs; an admin sees everything (and may filter by either side).
    if (viewer.role === 'PATIENT') {
      where.patientId = viewer.userId;
    } else if (viewer.role === 'DOCTOR') {
      const profile = await this.prisma.doctor.findUnique({
        where: { userId: viewer.userId },
      });
      if (!profile) throw new NotFoundException('Doctor profile not found');
      where.doctorId = profile.id;
    } else {
      if (dto.doctorId) where.doctorId = dto.doctorId;
      if (dto.patientId) where.patientId = dto.patientId;
    }

    if (dto.status) where.status = dto.status;
    if (dto.dateFrom || dto.dateTo) {
      where.date = {};
      if (dto.dateFrom) where.date.gte = parseDate(dto.dateFrom);
      if (dto.dateTo) where.date.lte = parseDate(dto.dateTo);
    }

    const [items, total] = await Promise.all([
      this.prisma.appointment.findMany({
        where,
        include: appointmentInclude,
        orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.appointment.count({ where }),
    ]);
    return { items, total, page, limit, pages: Math.ceil(total / limit), tookMs: Date.now() - started };
  }

  async getById(viewer: { userId: string; role: string }, id: string) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id },
      include: appointmentInclude,
    });
    if (!appointment) throw new NotFoundException('Appointment not found');
    this.assertCanView(viewer, appointment);
    return appointment;
  }

  /** A patient cancels their own upcoming appointment (PENDING or CONFIRMED). */
  async cancelByPatient(patientId: string, id: string) {
    const appointment = await this.prisma.appointment.findUnique({ where: { id } });
    if (!appointment) throw new NotFoundException('Appointment not found');
    if (appointment.patientId !== patientId) {
      throw new ForbiddenException('You can only cancel your own appointments');
    }
    if (!['PENDING', 'CONFIRMED'].includes(appointment.status)) {
      throw new BadRequestException(`Cannot cancel an appointment with status ${appointment.status}`);
    }
    const dateStr = appointment.date.toISOString().slice(0, 10);
    if (isPastDate(dateStr) || (isToday(dateStr) && appointment.startTime <= nowTimeString())) {
      throw new BadRequestException('Cannot cancel an appointment that already started');
    }

    const updated = await this.prisma.appointment.update({
      where: { id },
      data: { status: 'CANCELLED' },
      include: appointmentInclude,
    });
    await this.availability.invalidateSlots(appointment.doctorId, dateStr);
    return updated;
  }

  /**
   * Status changes by a doctor (their own appointments) or an admin.
   * Only sensible transitions are allowed — e.g. you cannot complete an
   * appointment that was never confirmed, or confirm one that was cancelled.
   */
  async updateStatus(
    viewer: { userId: string; role: string },
    id: string,
    status: AppointmentStatus,
    notes?: string,
  ) {
    const appointment = await this.prisma.appointment.findUnique({ where: { id } });
    if (!appointment) throw new NotFoundException('Appointment not found');

    if (viewer.role === 'DOCTOR') {
      const profile = await this.prisma.doctor.findUnique({
        where: { userId: viewer.userId },
      });
      if (!profile || profile.id !== appointment.doctorId) {
        throw new ForbiddenException('Doctors can only manage their own appointments');
      }
    } else if (viewer.role !== 'ADMIN') {
      throw new ForbiddenException('Only doctors and admins change appointment status');
    }

    const allowed: Record<string, AppointmentStatus[]> = {
      PENDING: ['CONFIRMED', 'CANCELLED'],
      CONFIRMED: ['COMPLETED', 'CANCELLED', 'NO_SHOW'],
      COMPLETED: [],
      CANCELLED: [],
      NO_SHOW: [],
    };
    if (!allowed[appointment.status].includes(status)) {
      throw new BadRequestException(
        `Cannot change status from ${appointment.status} to ${status}`,
      );
    }

    const updated = await this.prisma.appointment.update({
      where: { id },
      data: { status, ...(notes !== undefined ? { notes } : {}) },
      include: appointmentInclude,
    });
    if (status === 'CANCELLED') {
      const dateStr = appointment.date.toISOString().slice(0, 10);
      await this.availability.invalidateSlots(appointment.doctorId, dateStr);
    }
    return updated;
  }

  private assertCanView(
    viewer: { userId: string; role: string },
    appointment: { patientId: string; doctor: { userId: string } },
  ) {
    if (viewer.role === 'ADMIN') return;
    if (viewer.role === 'PATIENT' && appointment.patientId === viewer.userId) return;
    if (viewer.role === 'DOCTOR' && appointment.doctor.userId === viewer.userId) return;
    throw new ForbiddenException('You do not have permission to view this appointment');
  }
}
