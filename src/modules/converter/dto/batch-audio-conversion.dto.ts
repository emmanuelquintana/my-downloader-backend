import { IsOptional, IsString, IsIn, IsInt, ValidateNested, IsArray, IsNotEmpty } from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

export class FileConfigDto {
    @ApiProperty({ description: 'Exact name of the file to apply settings to', example: 'video.mp4' })
    @IsString()
    @IsNotEmpty()
    filename: string;

    @ApiProperty({ description: 'Audio bitrate (kbps)', enum: ['128', '192', '320'], default: '192', required: false })
    @IsOptional()
    @IsString()
    @IsIn(['128', '192', '320'])
    bitrate?: string;

    @ApiProperty({ description: 'Audio sample rate (Hz)', enum: [44100, 48000], default: 44100, required: false })
    @IsOptional()
    @IsInt()
    @Type(() => Number)
    @IsIn([44100, 48000])
    sampleRate?: number;
}

export class BatchAudioConversionDto {
    @ApiProperty({ type: 'array', items: { type: 'string', format: 'binary' }, description: 'Files to process' })
    files: any[];

    @ApiProperty({
        description: 'List of configurations per file',
        type: [FileConfigDto],
        example: [
            { filename: 'video.mp4', bitrate: '320', sampleRate: 48000 },
            { filename: 'audio.mp3', bitrate: '128' }
        ]
    })
    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => FileConfigDto)
    @Transform(({ value }) => {
        if (typeof value === 'string') {
            try {
                return JSON.parse(value);
            } catch (e) {
                // Try to handle "obj,obj" format (missing brackets) which is common in manual curl construction
                try {
                    return JSON.parse(`[${value}]`);
                } catch (e2) {
                    return [];
                }
            }
        }
        if (Array.isArray(value)) {
            return value.flatMap(v => {
                if (typeof v === 'string') {
                    try {
                        const parsed = JSON.parse(v);
                        return Array.isArray(parsed) ? parsed : [parsed];
                    } catch (e) {
                        try {
                            return JSON.parse(`[${v}]`);
                        } catch {
                            return [];
                        }
                    }
                }
                return v;
            });
        }
        return value;
    })
    configurations?: FileConfigDto[];
}
