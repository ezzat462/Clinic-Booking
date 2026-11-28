import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { diskStorage } from 'multer';
import { extname, join } from 'path';
import { mkdirSync } from 'fs';
import { Role, VerificationStatus } from '@prisma/client';
import { DoctorsService } from './doctors.service';
import {
  CreateDoctorDto,
  CreateDoctorWithUserDto,
  ListDoctorsDto,
  ReviewVerificationDto,
  UpdateDoctorDto,
  UploadDocumentDto,
} from './dto/doctor.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';

// Document uploads: only scans/photos of papers, max 5MB each, stored
// under uploads/doctors/<userId>/ and served statically at /uploads/...
const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
const ALLOWED_DOCUMENT_TYPES = new Set(['.pdf', '.jpg', '.jpeg', '.png']);

const documentUploadOptions = {
  storage: diskStorage({
    destination: (req: any, _file, cb) => {
      // Guards run before interceptors, so req.user is already set.
      const dir = join(process.cwd(), 'uploads', 'doctors', req.user?.userId ?? 'unknown');
      mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (req: any, file, cb) => {
      // The type field is sent before the file by the frontend form.
      const type = typeof req.body?.type === 'string' ? req.body.type : 'document';
      cb(null, `${type}-${Date.now()}${extname(file.originalname).toLowerCase()}`);
    },
  }),
  limits: { fileSize: MAX_DOCUMENT_BYTES },
  fileFilter: (_req: any, file: Express.Multer.File, cb: any) => {
    const ext = extname(file.originalname).toLowerCase();
    const okMime = ['application/pdf', 'image/jpeg', 'image/png'].includes(file.mimetype);
    if (okMime && ALLOWED_DOCUMENT_TYPES.has(ext)) return cb(null, true);
    cb(new BadRequestException('Only PDF, JPG and PNG files are allowed (max 5MB)'), false);
  },
};

@ApiTags('doctors')
@Controller('doctors')
export class DoctorsController {
  constructor(private readonly doctorsService: DoctorsService) {}

  @Get()
  list(@Query() dto: ListDoctorsDto) {
    return this.doctorsService.list(dto);
  }

  // Static routes must be defined before GET ':id' — otherwise "me" /
  // "specialties" / "verification" are read as ids.
  @Get('specialties')
  listSpecialties() {
    return this.doctorsService.listSpecialties();
  }

  @Get('admin/all')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  listAllAdmin(@Query('verificationStatus') status?: VerificationStatus) {
    return this.doctorsService.listAllAdmin(status);
  }

  @Get('verification/pending')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  listPendingVerifications() {
    return this.doctorsService.listPendingVerifications();
  }

  @Get('me')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.DOCTOR)
  getMyProfile(@CurrentUser() user: { userId: string }) {
    return this.doctorsService.getMyProfile(user.userId);
  }

  @Get('me/verification')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.DOCTOR)
  getMyVerification(@CurrentUser() user: { userId: string }) {
    return this.doctorsService.getMyVerification(user.userId);
  }

  @Post('me/submit-verification')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.DOCTOR)
  submitVerification(@CurrentUser() user: { userId: string }) {
    return this.doctorsService.submitVerification(user.userId);
  }

  /**
   * Upload one proof document (multipart/form-data: field "type" + file
   * "file"). One file per type — re-uploading replaces the previous one.
   */
  @Post('me/documents')
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.DOCTOR)
  @UseInterceptors(FileInterceptor('file', documentUploadOptions))
  uploadDocument(
    @CurrentUser() user: { userId: string },
    @Body() dto: UploadDocumentDto,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) throw new BadRequestException('No file uploaded');
    const fileUrl = `/uploads/doctors/${user.userId}/${file.filename}`;
    return this.doctorsService.uploadDocument(user.userId, dto.type, {
      fileUrl,
      fileName: file.originalname,
    });
  }

  @Get(':id/documents')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.DOCTOR)
  listDocuments(
    @Param('id') id: string,
    @CurrentUser() user: { userId: string; role: string },
  ) {
    return this.doctorsService.listDocuments(id, user);
  }

  @Get(':id')
  getById(@Param('id') id: string) {
    return this.doctorsService.getById(id);
  }

  @Post()
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.DOCTOR)
  create(
    @CurrentUser() user: { userId: string; role: string },
    @Body() dto: CreateDoctorDto,
  ) {
    return this.doctorsService.create(user, dto);
  }

  /**
   * Admin creates a doctor account AND profile in one call, so the admin
   * panel can onboard a doctor without a separate register step. The
   * profile is created APPROVED — the admin verified the doctor in person.
   */
  @Post('with-user')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  createWithUser(@Body() dto: CreateDoctorWithUserDto) {
    return this.doctorsService.createWithUser(dto);
  }

  @Patch(':id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.DOCTOR)
  update(
    @CurrentUser() user: { userId: string; role: string },
    @Param('id') id: string,
    @Body() dto: UpdateDoctorDto,
  ) {
    return this.doctorsService.update(user, id, dto);
  }

  /**
   * Admin decision on a doctor's verification papers. APPROVED makes the
   * doctor visible in listings and bookable; REJECTED needs a note telling
   * the doctor what to fix.
   */
  @Patch(':id/verification')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  reviewVerification(@Param('id') id: string, @Body() dto: ReviewVerificationDto) {
    return this.doctorsService.reviewVerification(id, dto);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  remove(@Param('id') id: string) {
    return this.doctorsService.remove(id);
  }
}
