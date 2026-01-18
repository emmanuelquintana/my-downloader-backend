import { IsUrl, IsOptional, IsString, IsIn } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class SingleDownloadDto {
    @ApiProperty({ description: 'YouTube URL', example: 'https://www.youtube.com/watch?v=video1' })
    @IsUrl()
    url: string;

    @ApiProperty({
        description: 'Quality (e.g., "1080p", "720p", "best")',
        example: 'best',
        required: false
    })
    @IsOptional()
    @IsString()
    quality?: string;

    @ApiProperty({
        description: 'Type: "video" or "audio"',
        example: 'video',
        enum: ['video', 'audio'],
        required: false,
        default: 'video'
    })
    @IsOptional()
    @IsString()
    @IsIn(['video', 'audio'])
    type?: 'video' | 'audio';
}
