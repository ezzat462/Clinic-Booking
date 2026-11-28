import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CacheService } from '../cache/cache.service';
import {
  dayOfWeek,
  isPastDate,
  isToday,
  isValidDateString,
  minutesToTime,
  nowTimeString,
  timeToMinutes,
} from '../common/time';

export interface Slot {
  startTime: string;
  endTime: string;
  available: boolean;
}

export interface CreateScheduleDto {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  slotMinutes?: number;
}

export interface UpdateScheduleDto {
  dayOfWeek?: number;
  startTime?: string;
  endTime?: string;
  slotMinutes?: number;
  isActive?: boolean;
}

/**
 * Availability — turns a doctor's weekly working schedule into concrete
 * bookable time slots for a given day.
 *
 * Study note: slots are GENERATED, not stored. The schedule says "Mondays
 * 09:00–13:00, 30-minute slots"; the slot list for a Monday is computed
 * from that, then any slot that already has an appointment (or has already
 * passed today) is marked unavailable. Generating keeps the data model
 * small and makes schedule changes apply immediately.
 */
@Injectable()
export class AvailabilityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  async getSlots(doctorId: string, date: string) {
    const started = Date.now();
    if (!isValidDateString(date)) {
      throw new BadRequestException('date must be YYYY-MM-DD');
    }
    if (isPastDate(date)) {
      throw new BadRequestException('Cannot list slots for a past date');
    }

    const cacheKey = `slots:${doctorId}:${date}`;
    const cached = await this.cache.get(cacheKey);
    if (cached) {
      const parsed = JSON.parse(cached);
      return { ...parsed, tookMs: Date.now() - started, cached: true };
    }

    const doctor = await this.prisma.doctor.findUnique({ where: { id: doctorId } });
    if (!doctor) throw new NotFoundException('Doctor not found');

    const dow = dayOfWeek(date);
    const schedules = await this.prisma.workingSchedule.findMany({
      where: { doctorId, dayOfWeek: dow, isActive: true },
      orderBy: { startTime: 'asc' },
    });

    const booked = await this.prisma.appointment.findMany({
      where: {
        doctorId,
        date: new Date(`${date}T00:00:00.000Z`),
        status: { not: 'CANCELLED' },
      },
      select: { startTime: true },
    });
    const bookedSet = new Set(booked.map((b) => b.startTime));

    const nowTime = isToday(date) ? nowTimeString() : null;
    const slots: Slot[] = [];
    for (const s of schedules) {
      const start = timeToMinutes(s.startTime);
      const end = timeToMinutes(s.endTime);
      const step = s.slotMinutes || 30;
      for (let m = start; m + step <= end; m += step) {
        const slotStart = minutesToTime(m);
        const slotEnd = minutesToTime(m + step);
        const inPast = nowTime !== null && slotStart <= nowTime;
        slots.push({
          startTime: slotStart,
          endTime: slotEnd,
          available: !bookedSet.has(slotStart) && !inPast,
        });
      }
    }

    const result = { doctorId, date, slots, tookMs: Date.now() - started };
    await this.cache.set(cacheKey, JSON.stringify(result), 60);
    return result;
  }

  /** Drop the cached slot list for one doctor+date (after a booking or a cancel). */
  async invalidateSlots(doctorId: string, date: string) {
    await this.cache.del(`slots:${doctorId}:${date}`);
  }

  /** Drop all cached slot lists for a doctor (after a schedule change). */
  async invalidateDoctorSlots(doctorId: string) {
    await this.cache.delByPrefix(`slots:${doctorId}:`);
  }

  async listSchedules(doctorId: string) {
    const doctor = await this.prisma.doctor.findUnique({ where: { id: doctorId } });
    if (!doctor) throw new NotFoundException('Doctor not found');
    return this.prisma.workingSchedule.findMany({
      where: { doctorId },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });
  }

  async createSchedule(
    requester: { userId: string; role: string },
    doctorId: string,
    dto: CreateScheduleDto,
  ) {
    await this.assertCanManageSchedule(requester, doctorId);
    this.validateScheduleInput(dto.dayOfWeek, dto.startTime, dto.endTime, dto.slotMinutes);

    const existing = await this.prisma.workingSchedule.findUnique({
      where: { doctorId_dayOfWeek_startTime: { doctorId, dayOfWeek: dto.dayOfWeek, startTime: dto.startTime } },
    });
    if (existing) {
      throw new BadRequestException('A schedule already exists for this day and start time');
    }
    const schedule = await this.prisma.workingSchedule.create({
      data: {
        doctorId,
        dayOfWeek: dto.dayOfWeek,
        startTime: dto.startTime,
        endTime: dto.endTime,
        slotMinutes: dto.slotMinutes ?? 30,
      },
    });
    await this.invalidateDoctorSlots(doctorId);
    return schedule;
  }

  async updateSchedule(
    requester: { userId: string; role: string },
    id: string,
    dto: UpdateScheduleDto,
  ) {
    const schedule = await this.prisma.workingSchedule.findUnique({ where: { id } });
    if (!schedule) throw new NotFoundException('Schedule not found');
    await this.assertCanManageSchedule(requester, schedule.doctorId);

    const dayOfWeekValue = dto.dayOfWeek ?? schedule.dayOfWeek;
    const startTime = dto.startTime ?? schedule.startTime;
    const endTime = dto.endTime ?? schedule.endTime;
    this.validateScheduleInput(dayOfWeekValue, startTime, endTime, dto.slotMinutes ?? schedule.slotMinutes);

    const updated = await this.prisma.workingSchedule.update({
      where: { id },
      data: {
        dayOfWeek: dayOfWeekValue,
        startTime,
        endTime,
        ...(dto.slotMinutes !== undefined ? { slotMinutes: dto.slotMinutes } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
    await this.invalidateDoctorSlots(schedule.doctorId);
    return updated;
  }

  async deleteSchedule(requester: { userId: string; role: string }, id: string) {
    const schedule = await this.prisma.workingSchedule.findUnique({ where: { id } });
    if (!schedule) throw new NotFoundException('Schedule not found');
    await this.assertCanManageSchedule(requester, schedule.doctorId);
    await this.prisma.workingSchedule.delete({ where: { id } });
    await this.invalidateDoctorSlots(schedule.doctorId);
    return { deleted: true };
  }

  /** Admins manage any doctor; a doctor manages only their own schedule. */
  private async assertCanManageSchedule(
    requester: { userId: string; role: string },
    doctorId: string,
  ) {
    if (requester.role === 'ADMIN') return;
    if (requester.role !== 'DOCTOR') {
      throw new ForbiddenException('Only doctors and admins manage schedules');
    }
    const profile = await this.prisma.doctor.findUnique({
      where: { userId: requester.userId },
    });
    if (!profile || profile.id !== doctorId) {
      throw new ForbiddenException('Doctors can only manage their own schedule');
    }
  }

  private validateScheduleInput(
    dayOfWeekValue: number,
    startTime: string,
    endTime: string,
    slotMinutes?: number,
  ) {
    if (!Number.isInteger(dayOfWeekValue) || dayOfWeekValue < 0 || dayOfWeekValue > 6) {
      throw new BadRequestException('dayOfWeek must be 0 (Sunday) to 6 (Saturday)');
    }
    if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(startTime) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(endTime)) {
      throw new BadRequestException('startTime and endTime must be HH:MM (24h)');
    }
    if (timeToMinutes(endTime) <= timeToMinutes(startTime)) {
      throw new BadRequestException('endTime must be after startTime');
    }
    if (slotMinutes !== undefined && (!Number.isInteger(slotMinutes) || slotMinutes < 10 || slotMinutes > 120)) {
      throw new BadRequestException('slotMinutes must be between 10 and 120');
    }
  }
}
