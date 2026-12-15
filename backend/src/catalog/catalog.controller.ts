import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, RolesGuard } from '../auth/guards';
import { Roles } from '../auth/roles.decorator';
import { CatalogService } from './catalog.service';
import {
  CreateProductDto,
  UpdateProductDto,
  ValidateCouponDto,
} from './dto/catalog.dto';

@ApiTags('Catálogo y Cupones')
@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @ApiOperation({ summary: 'Resumen general del catálogo, sabores y cupones' })
  @Get()
  getOverview() {
    return this.catalogService.getStorefrontOverview();
  }

  @ApiOperation({ summary: 'Listar productos filtrados por categoría o búsqueda' })
  @Get('products')
  getProducts(
    @Query('category') category?: string,
    @Query('search') search?: string,
    @Query('includeInactive') includeInactive?: string,
  ) {
    return this.catalogService.getProducts({
      category,
      search,
      includeInactive: includeInactive === 'true',
    });
  }

  @ApiOperation({ summary: 'Obtener detalle de un producto por ID' })
  @Get('products/:id')
  getProduct(@Param('id', ParseIntPipe) id: number) {
    return this.catalogService.getProductById(id);
  }

  @ApiBearerAuth()
  @ApiOperation({ summary: 'Crear producto en el catálogo (ADMIN)' })
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @Post('products')
  createProduct(@Body() dto: CreateProductDto) {
    return this.catalogService.createProduct(dto);
  }

  @ApiBearerAuth()
  @ApiOperation({ summary: 'Actualizar producto o restaurar estado activo (ADMIN)' })
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @Patch('products/:id')
  updateProduct(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateProductDto,
  ) {
    return this.catalogService.updateProduct(id, dto);
  }

  @ApiBearerAuth()
  @ApiOperation({ summary: 'Eliminación lógica de producto (active = 0) (ADMIN)' })
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @Delete('products/:id')
  deleteProduct(@Param('id', ParseIntPipe) id: number) {
    return this.catalogService.deleteProduct(id);
  }

  @Get('flavors')
  getFlavors() {
    return this.catalogService.getFlavors();
  }

  @Get('coupons')
  getCoupons() {
    return this.catalogService.getPublicCoupons();
  }

  @Post('validate-coupon')
  validateCoupon(@Body() dto: ValidateCouponDto) {
    return this.catalogService.validateCoupon(dto);
  }
}
