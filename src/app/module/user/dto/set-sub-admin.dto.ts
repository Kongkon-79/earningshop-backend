import { IsBoolean } from 'class-validator';

export class SetSubAdminDto {
  @IsBoolean()
  isSubAdmin!: boolean;
}
