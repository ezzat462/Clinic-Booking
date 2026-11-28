import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { promises as fs } from 'fs';
import { join } from 'path';
import { DocumentType, VerificationStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateDoctorDto,
  CreateDoctorWithUserDto,
  ListDoctorsDto,
  ReviewVerificationDto,
  UpdateDoctorDto,
} from './dto/doctor.dto';

const doctorInclude = {
  user: { select: { id: true, name: true, email: true, phone: true } },
};

const verificationInclude = {
  ...doctorInclude,
  documents: { orderBy: { uploadedAt: 'asc' } },
} as const;

// The three documents every doctor MUST provide before their profile can
// be submitted for admin review (Egyptian context).
const MANDATORY_DOCS: DocumentType[] = [
  'SYNDICATE_LICENSE',
  'DEGREE_CERTIFICATE',
  'NATIONAL_ID',
];

// Profile fields the admin checks against the documents. The name on the
// national ID must match the name on the degree and the syndicate license
// — the admin verifies that by reading the uploaded scans.
const REQUIRED_FIELDS = [
  'licenseNumber',
  'nationalId',
  'university',
  'graduationYear',
] as const;

/**
 * Doctors — a doctor is a User with role DOCTOR plus a Doctor profile
 * (specialty, bio, fee, rating). The profile is created by an admin, or
 * by the doctor themselves for their own account.
 *
 * Verification: a self-registered doctor starts PENDING and is invisible
 * to the public until an admin approves their papers. Only APPROVED
 * doctors appear in listings/search/specialties and can take bookings.
 */
@Injectable()
export class DoctorsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Public listing — APPROVED doctors only. */
  async list(dto: ListDoctorsDto) {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 12;
    const where: any = { verificationStatus: 'APPROVED' };
    if (dto.specialty) where.specialty = dto.specialty;
    if (dto.q) {
      where.user = { name: { contains: dto.q, mode: 'insensitive' } };
    }

    const orderBy: any =
      dto.sort === 'fee_asc'
        ? { consultationFee: 'asc' }
        : dto.sort === 'fee_desc'
          ? { consultationFee: 'desc' }
          : dto.sort === 'newest'
            ? { createdAt: 'desc' }
            : { rating: 'desc' };

    const [items, total] = await Promise.all([
      this.prisma.doctor.findMany({
        where,
        include: doctorInclude,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.doctor.count({ where }),
    ]);
    return { items, total, page, limit, pages: Math.ceil(total / limit) };
  }

  /** Admin listing — every doctor, optionally filtered by verification status. */
  async listAllAdmin(status?: VerificationStatus) {
    const where: any = {};
    if (status) where.verificationStatus = status;
    return this.prisma.doctor.findMany({
      where,
      include: doctorInclude,
      orderBy: { createdAt: 'desc' },
    });
  }

  /** Public specialties — only specialties of APPROVED doctors. */
  async listSpecialties(): Promise<string[]> {
    const rows = await this.prisma.doctor.findMany({
      where: { verificationStatus: 'APPROVED' },
      select: { specialty: true },
      distinct: ['specialty'],
      orderBy: { specialty: 'asc' },
    });
    return rows.map((r) => r.specialty);
  }

  /** Public doctor page — unapproved doctors are hidden (404). */
  async getById(id: string) {
    const doctor = await this.prisma.doctor.findUnique({
      where: { id },
      include: {
        ...doctorInclude,
        schedules: { orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }] },
        reviews: {
          orderBy: { createdAt: 'desc' },
          take: 5,
          include: { patient: { select: { id: true, name: true } } },
        },
      },
    });
    if (!doctor || doctor.verificationStatus !== 'APPROVED') {
      throw new NotFoundException('Doctor not found');
    }
    return doctor;
  }

  /** Admin view of any doctor, including their verification documents. */
  async getByIdAdmin(id: string) {
    const doctor = await this.prisma.doctor.findUnique({
      where: { id },
      include: verificationInclude,
    });
    if (!doctor) throw new NotFoundException('Doctor not found');
    return doctor;
  }

  async getMyProfile(userId: string) {
    const doctor = await this.prisma.doctor.findUnique({
      where: { userId },
      include: {
        ...doctorInclude,
        schedules: { orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }] },
      },
    });
    if (!doctor) throw new NotFoundException('Doctor profile not found for this account');
    return doctor;
  }

  async create(requester: { userId: string; role: string }, dto: CreateDoctorDto) {
    // A doctor may only create their own profile; an admin may create any.
    if (requester.role === 'DOCTOR' && requester.userId !== dto.userId) {
      throw new ForbiddenException('Doctors can only create their own profile');
    }
    const user = await this.prisma.user.findUnique({ where: { id: dto.userId } });
    if (!user) throw new NotFoundException('User not found');
    if (user.role !== 'DOCTOR') {
      throw new BadRequestException('The linked user must have the DOCTOR role');
    }
    const existing = await this.prisma.doctor.findUnique({ where: { userId: dto.userId } });
    if (existing) throw new ConflictException('This user already has a doctor profile');

    return this.prisma.doctor.create({
      data: {
        userId: dto.userId,
        specialty: dto.specialty,
        bio: dto.bio,
        bioAr: dto.bioAr,
        nameAr: dto.nameAr,
        photoUrl: dto.photoUrl,
        consultationFee: dto.consultationFee,
        licenseNumber: dto.licenseNumber,
        nationalId: dto.nationalId,
        university: dto.university,
        graduationYear: dto.graduationYear,
        specialtyCertificate: dto.specialtyCertificate,
        // verificationStatus defaults to PENDING — the doctor is invisible
        // until an admin approves them (see submitVerification).
      },
      include: doctorInclude,
    });
  }

  /**
   * Create a DOCTOR user and their profile atomically (admin onboarding).
   * The admin already verified this doctor in person, so the profile is
   * created APPROVED and is visible/bookable right away.
   */
  async createWithUser(dto: CreateDoctorWithUserDto) {
    const existing = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (existing) throw new ConflictException('Email already registered');
    const password = await bcrypt.hash(dto.password, 10);
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: dto.email,
          password,
          name: dto.name,
          phone: dto.phone,
          role: 'DOCTOR',
        },
      });
      return tx.doctor.create({
        data: {
          userId: user.id,
          specialty: dto.specialty,
          bio: dto.bio,
          bioAr: dto.bioAr,
          nameAr: dto.nameAr,
          photoUrl: dto.photoUrl,
          consultationFee: dto.consultationFee,
          licenseNumber: dto.licenseNumber,
          nationalId: dto.nationalId,
          university: dto.university,
          graduationYear: dto.graduationYear,
          specialtyCertificate: dto.specialtyCertificate,
          verificationStatus: 'APPROVED',
          verificationSubmittedAt: new Date(),
        },
        include: doctorInclude,
      });
    });
  }

  /**
   * Update a doctor profile. An admin may update any doctor; a doctor may
   * only update their own profile (used to correct papers after a rejection).
   */
  async update(
    requester: { userId: string; role: string },
    id: string,
    dto: UpdateDoctorDto,
  ) {
    const doctor = await this.prisma.doctor.findUnique({ where: { id } });
    if (!doctor) throw new NotFoundException('Doctor not found');
    if (requester.role === 'DOCTOR' && doctor.userId !== requester.userId) {
      throw new ForbiddenException('Doctors can only update their own profile');
    }
    return this.prisma.doctor.update({
      where: { id },
      data: {
        ...(dto.specialty !== undefined ? { specialty: dto.specialty } : {}),
        ...(dto.bio !== undefined ? { bio: dto.bio } : {}),
        ...(dto.bioAr !== undefined ? { bioAr: dto.bioAr } : {}),
        ...(dto.nameAr !== undefined ? { nameAr: dto.nameAr } : {}),
        ...(dto.photoUrl !== undefined ? { photoUrl: dto.photoUrl } : {}),
        ...(dto.consultationFee !== undefined
          ? { consultationFee: dto.consultationFee }
          : {}),
        ...(dto.licenseNumber !== undefined ? { licenseNumber: dto.licenseNumber } : {}),
        ...(dto.nationalId !== undefined ? { nationalId: dto.nationalId } : {}),
        ...(dto.university !== undefined ? { university: dto.university } : {}),
        ...(dto.graduationYear !== undefined
          ? { graduationYear: dto.graduationYear }
          : {}),
        ...(dto.specialtyCertificate !== undefined
          ? { specialtyCertificate: dto.specialtyCertificate }
          : {}),
      },
      include: doctorInclude,
    });
  }

  async remove(id: string) {
    const doctor = await this.prisma.doctor.findUnique({ where: { id } });
    if (!doctor) throw new NotFoundException('Doctor not found');

    // Never delete a doctor who still has upcoming appointments — the
    // patients booked those slots and the history must stay intact.
    const upcoming = await this.prisma.appointment.count({
      where: {
        doctorId: id,
        status: { in: ['PENDING', 'CONFIRMED'] },
      },
    });
    if (upcoming > 0) {
      throw new ConflictException(
        `Cannot delete this doctor: ${upcoming} upcoming appointment(s) still booked`,
      );
    }
    await this.prisma.doctor.delete({ where: { id } });
    return { deleted: true };
  }

  /** Resolve the Doctor profile id for a user id (used by doctor-scoped endpoints). */
  async findProfileByUserId(userId: string) {
    return this.prisma.doctor.findUnique({ where: { userId } });
  }

  // ---------- Verification ----------

  /**
   * A doctor uploads one proof document. One file per type: re-uploading
   * replaces the previous file (old file deleted from disk, record upserted).
   */
  async uploadDocument(
    userId: string,
    type: DocumentType,
    file: { fileUrl: string; fileName: string },
  ) {
    const doctor = await this.prisma.doctor.findUnique({ where: { userId } });
    if (!doctor) throw new NotFoundException('Doctor profile not found for this account');

    const existing = await this.prisma.doctorDocument.findUnique({
      where: { doctorId_type: { doctorId: doctor.id, type } },
    });
    if (existing) {
      // Best effort: the stored file may already be gone (dev machine cleanup).
      await fs.unlink(this.filePath(existing.fileUrl)).catch(() => undefined);
    }
    return this.prisma.doctorDocument.upsert({
      where: { doctorId_type: { doctorId: doctor.id, type } },
      create: { doctorId: doctor.id, type, fileUrl: file.fileUrl, fileName: file.fileName },
      update: { fileUrl: file.fileUrl, fileName: file.fileName },
    });
  }

  /** A doctor's (or admin's) view of one doctor's uploaded documents. */
  async listDocuments(doctorId: string, requester: { userId: string; role: string }) {
    const doctor = await this.prisma.doctor.findUnique({ where: { id: doctorId } });
    if (!doctor) throw new NotFoundException('Doctor not found');
    if (requester.role === 'DOCTOR' && doctor.userId !== requester.userId) {
      throw new ForbiddenException('Doctors can only view their own documents');
    }
    return this.prisma.doctorDocument.findMany({
      where: { doctorId },
      orderBy: { uploadedAt: 'asc' },
    });
  }

  /**
   * The doctor's own verification state: profile + documents + what is
   * still missing before they can submit for review.
   */
  async getMyVerification(userId: string) {
    const doctor = await this.prisma.doctor.findUnique({
      where: { userId },
      include: verificationInclude,
    });
    if (!doctor) throw new NotFoundException('Doctor profile not found for this account');
    const { missingFields, missingDocuments } = this.missingItems(doctor);
    return {
      doctor,
      documents: doctor.documents,
      missingFields,
      missingDocuments,
      canSubmit: missingFields.length === 0 && missingDocuments.length === 0,
      submitted: doctor.verificationSubmittedAt !== null,
    };
  }

  /**
   * Submit the profile for admin review. Refuses until every required
   * field is filled and the three mandatory documents are uploaded.
   * A REJECTED doctor re-submits here after fixing their papers — the
   * status goes back to PENDING.
   */
  async submitVerification(userId: string) {
    const doctor = await this.prisma.doctor.findUnique({
      where: { userId },
      include: { documents: true },
    });
    if (!doctor) throw new NotFoundException('Doctor profile not found for this account');
    if (doctor.verificationStatus === 'APPROVED') {
      throw new BadRequestException('This doctor is already verified');
    }
    const { missingFields, missingDocuments } = this.missingItems(doctor);
    if (missingFields.length > 0 || missingDocuments.length > 0) {
      throw new BadRequestException(
        `Cannot submit for review yet. Missing: ${[...missingFields, ...missingDocuments].join(', ')}`,
      );
    }
    return this.prisma.doctor.update({
      where: { id: doctor.id },
      data: {
        verificationStatus: 'PENDING',
        verificationNote: null,
        verificationSubmittedAt: new Date(),
      },
      include: doctorInclude,
    });
  }

  /** Admin review queue: submitted doctors waiting for a decision, oldest first. */
  async listPendingVerifications() {
    return this.prisma.doctor.findMany({
      where: {
        verificationStatus: 'PENDING',
        verificationSubmittedAt: { not: null },
      },
      include: verificationInclude,
      orderBy: { verificationSubmittedAt: 'asc' },
    });
  }

  /**
   * Admin decision. APPROVED → the doctor becomes visible in listings and
   * can take bookings. REJECTED → the doctor sees the note, fixes their
   * papers and re-submits. A rejection MUST carry a note so the doctor
   * knows what to fix.
   */
  async reviewVerification(id: string, dto: ReviewVerificationDto) {
    const doctor = await this.prisma.doctor.findUnique({ where: { id } });
    if (!doctor) throw new NotFoundException('Doctor not found');
    if (doctor.verificationStatus === 'APPROVED' && dto.status === 'APPROVED') {
      throw new BadRequestException('This doctor is already verified');
    }
    if (dto.status === 'REJECTED' && !dto.note?.trim()) {
      throw new BadRequestException('A rejection note is required so the doctor knows what to fix');
    }
    return this.prisma.doctor.update({
      where: { id },
      data: {
        verificationStatus: dto.status,
        verificationNote: dto.status === 'REJECTED' ? dto.note!.trim() : null,
        // A rejected doctor leaves the review queue until they re-submit.
        ...(dto.status === 'REJECTED' ? { verificationSubmittedAt: null } : {}),
      },
      include: doctorInclude,
    });
  }

  private missingItems(doctor: {
    licenseNumber?: string | null;
    nationalId?: string | null;
    university?: string | null;
    graduationYear?: number | null;
    documents?: { type: DocumentType }[];
  }) {
    const missingFields = REQUIRED_FIELDS.filter(
      (f) => doctor[f] === null || doctor[f] === undefined || doctor[f] === '',
    );
    const uploaded = new Set((doctor.documents ?? []).map((d) => d.type));
    const missingDocuments = MANDATORY_DOCS.filter((t) => !uploaded.has(t));
    return { missingFields: missingFields as string[], missingDocuments };
  }

  private filePath(fileUrl: string): string {
    // fileUrl is stored as "/uploads/..." — resolve it under the project uploads dir.
    const relative = fileUrl.replace(/^\/uploads\//, '');
    return join(process.cwd(), 'uploads', relative);
  }
}
