import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AppointmentsService } from './appointments.service';
import {
  BookAppointmentDto,
  ListAppointmentsDto,
  UpdateAppointmentStatusDto,
} from './dto/appointment.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('appointments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('appointments')
export class AppointmentsController {
  constructor(private readonly appointmentsService: AppointmentsService) {}

  @Post()
  book(
    @CurrentUser() user: { userId: string },
    @Body() dto: BookAppointmentDto,
  ) {
    return this.appointmentsService.book(user.userId, dto);
  }

  @Get()
  list(
    @CurrentUser() user: { userId: string; role: string },
    @Query() dto: ListAppointmentsDto,
  ) {
    return this.appointmentsService.list(user, dto);
  }

  @Get(':id')
  getById(
    @CurrentUser() user: { userId: string; role: string },
    @Param('id') id: string,
  ) {
    return this.appointmentsService.getById(user, id);
  }

  /** Patient cancels their own upcoming appointment. */
  @Patch(':id/cancel')
  cancelByPatient(
    @CurrentUser() user: { userId: string },
    @Param('id') id: string,
  ) {
    return this.appointmentsService.cancelByPatient(user.userId, id);
  }

  /** Doctor (own) or admin changes status: confirm / complete / no-show / cancel. */
  @Patch(':id/status')
  updateStatus(
    @CurrentUser() user: { userId: string; role: string },
    @Param('id') id: string,
    @Body() dto: UpdateAppointmentStatusDto,
  ) {
    return this.appointmentsService.updateStatus(user, id, dto.status, dto.notes);
  }
}
