import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import {
  AvailabilityService,
  CreateScheduleDto,
  UpdateScheduleDto,
} from './availability.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('availability')
@Controller('doctors/:doctorId')
export class AvailabilityController {
  constructor(private readonly availabilityService: AvailabilityService) {}

  /** Bookable slots for one doctor on one day: GET /doctors/:doctorId/slots?date=YYYY-MM-DD */
  @Get('slots')
  getSlots(@Param('doctorId') doctorId: string, @Query('date') date: string) {
    return this.availabilityService.getSlots(doctorId, date);
  }

  @Get('schedules')
  listSchedules(@Param('doctorId') doctorId: string) {
    return this.availabilityService.listSchedules(doctorId);
  }

  @Post('schedules')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.DOCTOR)
  createSchedule(
    @CurrentUser() user: { userId: string; role: string },
    @Param('doctorId') doctorId: string,
    @Body() dto: CreateScheduleDto,
  ) {
    return this.availabilityService.createSchedule(user, doctorId, dto);
  }
}

@ApiTags('availability')
@Controller('schedules')
export class SchedulesController {
  constructor(private readonly availabilityService: AvailabilityService) {}

  @Patch(':id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.DOCTOR)
  updateSchedule(
    @CurrentUser() user: { userId: string; role: string },
    @Param('id') id: string,
    @Body() dto: UpdateScheduleDto,
  ) {
    return this.availabilityService.updateSchedule(user, id, dto);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.DOCTOR)
  deleteSchedule(
    @CurrentUser() user: { userId: string; role: string },
    @Param('id') id: string,
  ) {
    return this.availabilityService.deleteSchedule(user, id);
  }
}
