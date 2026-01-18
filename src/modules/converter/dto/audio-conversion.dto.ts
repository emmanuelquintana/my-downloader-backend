import { IsOptional, IsString, IsIn, IsNumber, IsInt } from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class AudioConversionDto {
    @ApiPropertyOptional({
        description: 'Audio bitrate (kbps)',
        enum: ['128', '192', '320'],
        default: '192'
    })
    @IsOptional()
    @IsString()
    @IsIn(['128', '192', '320'])
    bitrate?: string = '192';

    @ApiPropertyOptional({
        description: 'Audio sample rate (Hz)',
        enum: [44100, 48000],
        default: 44100
    })
    @IsOptional()
    @Transform(({ value }) => parseInt(value, 10))
    @IsInt()
    @IsIn([44100, 48000])
    sampleRate?: number = 44100;
}
