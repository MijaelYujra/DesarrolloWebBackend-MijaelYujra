import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export type OrderStatus =
  | 'RECIBIDO'
  | 'EN_PREPARACION'
  | 'EN_CAMINO'
  | 'ENTREGADO'
  | 'CANCELADO';

export type PaymentMethod = 'EFECTIVO' | 'NEQUI' | 'TARJETA';

export class CreateOrderItemDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  productId?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  flavorId?: number;

  @IsInt()
  @Min(1)
  @Max(50)
  quantity!: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  selectedFlavors?: string[];
}

export class CreateOrderDto {
  @IsString()
  @MinLength(2, { message: 'Ingresa el nombre de quien recibe' })
  customerName!: string;

  @IsEmail({}, { message: 'Ingresa un correo electrónico válido' })
  customerEmail!: string;

  @IsString()
  @MinLength(7, { message: 'Ingresa un teléfono de contacto válido' })
  customerPhone!: string;

  @IsString()
  @MinLength(5, { message: 'Ingresa la dirección de entrega completa' })
  deliveryAddress!: string;

  @IsIn(['EFECTIVO', 'NEQUI', 'TARJETA'])
  paymentMethod!: PaymentMethod;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  couponCode?: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Tu carrito no puede estar vacío' })
  @ValidateNested({ each: true })
  @Type(() => CreateOrderItemDto)
  items!: CreateOrderItemDto[];
}

export class UpdateOrderStatusDto {
  @IsIn([
    'RECIBIDO',
    'EN_PREPARACION',
    'EN_CAMINO',
    'ENTREGADO',
    'CANCELADO',
  ])
  status!: OrderStatus;
}
