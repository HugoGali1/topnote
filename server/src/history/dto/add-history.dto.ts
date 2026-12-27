import { IsObject, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class AddHistoryDto {
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  query!: string;

  @IsOptional()
  @IsObject()
  filters?: Record<string, unknown>;

  /** Cuenta a la que va; si la sesión es de otra, no se guarda nada. */
  @IsOptional()
  @IsUUID()
  accountId?: string;
}
