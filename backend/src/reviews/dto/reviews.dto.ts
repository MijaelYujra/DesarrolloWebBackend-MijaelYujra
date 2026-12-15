import { IsInt, IsOptional, IsString, Max, Min, MinLength } from 'class-validator';

export class CreateReviewDto {
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @IsString()
  @MinLength(6, { message: 'Cuéntanos un poco más en tu reseña (mín. 6 caracteres)' })
  comment!: string;

  @IsOptional()
  @IsString()
  tag?: string;
}
