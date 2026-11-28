import {
  IsEmail,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsNotEmpty,
  Max,
  Min,
  MinLength,
} from 'class-validator';
import { Type } from 'class-transformer';
import { DocumentType, VerificationStatus } from '@prisma/client';

// Verification fields shared by create/update: the papers a doctor must
// provide before an admin can approve them (Egyptian context).
class VerificationFields {
  @IsOptional()
  @IsString()
  licenseNumber?: string; // Egyptian Medical Syndicate membership number

  @IsOptional()
  @IsString()
  nationalId?: string; // national ID number (الرقم القومي)

  @IsOptional()
  @IsString()
  university?: string; // university that issued the MB BCh degree

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1950)
  @Max(2100)
  graduationYear?: number;

  @IsOptional()
  @IsString()
  specialtyCertificate?: string; // e.g. "Master's in Cardiology"
}

export class CreateDoctorDto extends VerificationFields {
  @IsString()
  @IsNotEmpty()
  userId!: string;

  @IsString()
  @IsNotEmpty()
  specialty!: string;

  @IsOptional()
  @IsString()
  bio?: string;

  @IsOptional()
  @IsString()
  bioAr?: string;

  @IsOptional()
  @IsString()
  nameAr?: string;

  @IsOptional()
  @IsString()
  photoUrl?: string;

  @IsNumber()
  @Min(0)
  consultationFee!: number;
}

export class UpdateDoctorDto extends VerificationFields {
  @IsOptional()
  @IsString()
  specialty?: string;

  @IsOptional()
  @IsString()
  bio?: string;

  @IsOptional()
  @IsString()
  bioAr?: string;

  @IsOptional()
  @IsString()
  nameAr?: string;

  @IsOptional()
  @IsString()
  photoUrl?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  consultationFee?: number;
}

export class CreateDoctorWithUserDto extends VerificationFields {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsString()
  @IsNotEmpty()
  specialty!: string;

  @IsOptional()
  @IsString()
  bio?: string;

  @IsOptional()
  @IsString()
  bioAr?: string;

  @IsOptional()
  @IsString()
  nameAr?: string;

  @IsOptional()
  @IsString()
  photoUrl?: string;

  @IsNumber()
  @Min(0)
  consultationFee!: number;
}

/** Admin decision on a doctor's verification. A rejection MUST carry a note. */
export class ReviewVerificationDto {
  @IsEnum(VerificationStatus)
  status!: VerificationStatus;

  @IsOptional()
  @IsString()
  note?: string;
}

/** Which proof document is being uploaded (sent as a form field). */
export class UploadDocumentDto {
  @IsEnum(DocumentType)
  type!: DocumentType;
}

export class ListDoctorsDto {
  @IsOptional()
  @IsString()
  specialty?: string;

  @IsOptional()
  @IsString()
  q?: string; // search by doctor name

  @IsOptional()
  @IsString()
  sort?: 'rating' | 'fee_asc' | 'fee_desc' | 'newest';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number = 12;
}
