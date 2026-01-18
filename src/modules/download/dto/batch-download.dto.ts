import { IsArray, IsUrl, ArrayMinSize, ArrayMaxSize, IsOptional, IsString, IsIn, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

export class BatchItemDto {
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

export class BatchDownloadDto {
    @ApiProperty({
        description: 'List of videos to download with individual settings',
        type: [BatchItemDto]
    })
    @IsArray()
    @ValidateNested({ each: true })
    @ArrayMinSize(1)
    @ArrayMaxSize(10)
    @Type(() => BatchItemDto)
    items: BatchItemDto[];
}
