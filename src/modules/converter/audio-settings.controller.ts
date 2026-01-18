import { Controller, Post, UseInterceptors, UploadedFile, UploadedFiles, Res, BadRequestException, Headers, HttpCode, HttpStatus, Body } from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiConsumes, ApiOkResponse, ApiBody } from '@nestjs/swagger';
import { ConverterService } from './converter.service';
import { AudioConversionDto } from './dto/audio-conversion.dto';
import { BatchAudioConversionDto } from './dto/batch-audio-conversion.dto';
import { IgnoreTransform } from '../../common/decorators/ignore-transform.decorator';
import * as express from 'express';

@ApiTags('Converter')
@Controller({
    path: 'converter',
    version: '1',
})
export class AudioSettingsController {
    constructor(private readonly converterService: ConverterService) { }

    @Post('audio-settings')
    @HttpCode(HttpStatus.OK)
    @IgnoreTransform()
    @UseInterceptors(FileInterceptor('file'))
    @ApiOperation({
        summary: 'Convert to MP3 with settings',
        description: 'Upload a video or audio file (MP3) and convert it to MP3 with custom bitrate/sample rate.'
    })
    @ApiConsumes('multipart/form-data')
    @ApiBody({
        schema: {
            type: 'object',
            properties: {
                file: {
                    type: 'string',
                    format: 'binary',
                    description: 'Video or Audio file to convert'
                },
                bitrate: {
                    type: 'string',
                    enum: ['128', '192', '320'],
                    default: '192',
                    description: 'Audio bitrate (kbps)'
                },
                sampleRate: {
                    type: 'number',
                    enum: [44100, 48000],
                    default: 44100,
                    description: 'Audio sample rate (Hz)'
                },
            },
            required: ['file']
        },
    })
    @ApiOkResponse({
        description: 'Converted/Processed MP3 file.',
        content: {
            'audio/mpeg': {
                schema: {
                    type: 'string',
                    format: 'binary',
                },
            },
        },
    })
    async convertWithSettings(
        @UploadedFile() file: Express.Multer.File,
        @Body() body: AudioConversionDto,
        @Res() res: express.Response,
        @Headers('x-trace-id') traceId: string
    ) {
        if (!file) {
            throw new BadRequestException('File is required');
        }

        try {
            const originalName = file.originalname.replace(/\.[^/.]+$/, "");
            const safeName = originalName.replace(/[^a-zA-Z0-9 \-_]/g, "").trim().substring(0, 50);
            const bitrate = body.bitrate || '192';
            const sampleRate = body.sampleRate || 44100;

            const filename = `${safeName}_${bitrate}kbps_${sampleRate}Hz.mp3`;

            res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
            res.setHeader('Content-Type', 'audio/mpeg');

            const audioStream = await this.converterService.convertBufferToMp3(file.buffer, traceId, {
                bitrate: body.bitrate,
                sampleRate: body.sampleRate
            });
            audioStream.pipe(res);

            audioStream.on('error', (err) => {
                console.error(`[TraceID: ${traceId}] Error stream audio conversion:`, err);
                if (!res.headersSent) {
                    res.status(500).send('Error generating audio stream');
                }
                res.end();
            });

        } catch (error) {
            console.error(`[TraceID: ${traceId}] Error init audio conversion:`, error);
            if (!res.headersSent) {
                res.status(500).send('Error initializing conversion');
            }
        }
    }

    @Post('audio-settings/batch')
    @HttpCode(HttpStatus.OK)
    @IgnoreTransform()
    @UseInterceptors(FilesInterceptor('files'))
    @ApiOperation({
        summary: 'Batch convert to MP3 with settings',
        description: 'Upload multiple files and optional configuration per file.'
    })
    @ApiConsumes('multipart/form-data')
    @ApiBody({ type: BatchAudioConversionDto })
    @ApiOkResponse({
        description: 'ZIP file containing converted MP3s.',
        content: {
            'application/zip': {
                schema: {
                    type: 'string',
                    format: 'binary',
                },
            },
        },
    })
    async convertBatchWithSettings(
        @UploadedFiles() files: Array<Express.Multer.File>,
        @Body() body: BatchAudioConversionDto,
        @Res() res: express.Response,
        @Headers('x-trace-id') traceId: string
    ) {
        if (!files || files.length === 0) {
            throw new BadRequestException('Files are required');
        }

        // Convert array of configs to Record<string, Config>
        const settings: Record<string, { bitrate?: string; sampleRate?: number }> = {};

        if (body.configurations && Array.isArray(body.configurations)) {
            body.configurations.forEach(config => {
                settings[config.filename] = {
                    bitrate: config.bitrate,
                    sampleRate: config.sampleRate
                };
            });
        }

        const archive = await this.converterService.convertBatch(files, traceId, settings);

        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Disposition', `attachment; filename="batch_audio_${Date.now()}.zip"`);

        archive.pipe(res);
    }
}
