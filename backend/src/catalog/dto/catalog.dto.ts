import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Min,
  MinLength,
} from 'class-validator';

export class CreateProductDto {
  @IsString()
  @MinLength(2)
  name!: string;

  @IsIn(['SALADO', 'DULCE', 'ESPECIAL', 'COMBO'])
  category!: 'SALADO' | 'DULCE' | 'ESPECIAL' | 'COMBO';

  @IsString()
  tag!: string;

  @IsOptional()
  @IsString()
  badge?: string;

  @IsInt()
  @Min(1000)
  price!: number;

  @IsString()
  @MinLength(5)
  description!: string;

  @IsOptional()
  @IsString()
  emoji?: string;

  @IsOptional()
  @IsIn(['orange', 'blue', 'gold', 'dark'])
  accent?: 'orange' | 'blue' | 'gold' | 'dark';

  @IsOptional()
  @IsString()
  imageUrl?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  features?: string[];

  @IsOptional()
  @IsBoolean()
  featured?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  stock?: number;
}

export class UpdateProductDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

  @IsOptional()
  @IsIn(['SALADO', 'DULCE', 'ESPECIAL', 'COMBO'])
  category?: 'SALADO' | 'DULCE' | 'ESPECIAL' | 'COMBO';

  @IsOptional()
  @IsString()
  tag?: string;

  @IsOptional()
  @IsString()
  badge?: string;

  @IsOptional()
  @IsInt()
  @Min(1000)
  price?: number;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  emoji?: string;

  @IsOptional()
  @IsIn(['orange', 'blue', 'gold', 'dark'])
  accent?: 'orange' | 'blue' | 'gold' | 'dark';

  @IsOptional()
  @IsString()
  imageUrl?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  features?: string[];

  @IsOptional()
  @IsBoolean()
  featured?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  stock?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class ValidateCouponDto {
  @IsString()
  code!: string;

  @IsInt()
  @Min(0)
  subtotal!: number;
}
