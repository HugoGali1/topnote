import { IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class AddFavoriteDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  perfumeId!: string;

  /** Cuenta a la que va; si la sesión es de otra, no se guarda nada. */
  @IsOptional()
  @IsUUID()
  accountId?: string;
}
