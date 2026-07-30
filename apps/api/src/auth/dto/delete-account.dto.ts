import { IsString, MaxLength, MinLength } from 'class-validator';

export class DeleteAccountDto {
  @IsString()
  @MaxLength(128)
  @MinLength(1)
  currentPassword: string;
}
