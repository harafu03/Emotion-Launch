import { IsInt, Max, Min } from 'class-validator';
export class TemperatureDto {
  @IsInt() @Min(0) @Max(100) value: number;
}
