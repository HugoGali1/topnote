import { ArrayMaxSize, IsArray, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class BulkFavoritesDto {
  @IsArray()
  @ArrayMaxSize(500)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(120, { each: true })
  perfumeIds!: string[];

  /** Cuenta a la que van; si la sesión es de otra, no se guarda nada. */
  @IsOptional()
  @IsUUID()
  accountId?: string;
}
