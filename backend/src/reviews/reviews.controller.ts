import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, RolesGuard } from '../auth/guards';
import { JwtPayload } from '../auth/jwt.strategy';
import { Roles } from '../auth/roles.decorator';
import { CreateReviewDto } from './dto/reviews.dto';
import { ReviewsService } from './reviews.service';

@ApiTags('Reseñas')
@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @ApiOperation({ summary: 'Listar reseñas y resumen estadístico de satisfacción' })
  @Get()
  getAll() {
    return this.reviewsService.getAll();
  }

  @ApiBearerAuth()
  @ApiOperation({ summary: 'Publicar reseña autenticada (marca compra verificada)' })
  @UseGuards(JwtAuthGuard)
  @Post()
  create(@Req() req: { user: JwtPayload }, @Body() dto: CreateReviewDto) {
    return this.reviewsService.create(req.user.sub, req.user.name, dto);
  }

  @ApiBearerAuth()
  @ApiOperation({ summary: 'Eliminar reseña (ADMIN)' })
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.reviewsService.remove(id);
  }
}
