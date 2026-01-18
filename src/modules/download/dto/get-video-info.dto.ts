import { IsUrl, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class GetVideoInfoDto {
    @ApiProperty({
        description: 'La URL completa del video (YouTube, TikTok, Twitter, etc.)',
        example: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        required: true
    })
    @IsNotEmpty()
    @IsUrl()
    url: string;
}