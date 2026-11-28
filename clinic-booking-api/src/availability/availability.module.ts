import { Module } from '@nestjs/common';
import { AvailabilityService } from './availability.service';
import { AvailabilityController, SchedulesController } from './availability.controller';

@Module({
  controllers: [AvailabilityController, SchedulesController],
  providers: [AvailabilityService],
  exports: [AvailabilityService],
})
export class AvailabilityModule {}
