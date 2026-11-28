import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ReviewsService } from './reviews.service';
import { CreateReviewDto } from './dto/review.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('reviews')
@Controller()
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Get('doctors/:doctorId/reviews')
  listForDoctor(@Param('doctorId') doctorId: string) {
    return this.reviewsService.listForDoctor(doctorId);
  }

  @Post('appointments/:appointmentId/reviews')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  addReview(
    @CurrentUser() user: { userId: string },
    @Param('appointmentId') appointmentId: string,
    @Body() dto: CreateReviewDto,
  ) {
    return this.reviewsService.addReview(user.userId, appointmentId, dto);
  }
}
