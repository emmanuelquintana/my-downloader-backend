import { Controller, Post, UseInterceptors, UploadedFile, Res, BadRequestException, Headers, HttpCode, HttpStatus, UploadedFiles } from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express'; // FilesInterceptor for batch
import { ApiTags, ApiOperation, ApiConsumes, ApiBody, ApiOkResponse } from '@nestjs/swagger';
import { ConverterService } from './converter.service';
import { IgnoreTransform } from '../../common/decorators/ignore-transform.decorator';

import * as express from 'express';

@ApiTags('Converter')
@Controller({
    path: 'converter',
    version: '1',
})
export class ConverterController {
    constructor(private readonly converterService: ConverterService) { }

    @Post('mp3')
    @HttpCode(HttpStatus.OK)
    @IgnoreTransform()
    @UseInterceptors(FileInterceptor('file'))
    @ApiOperation({
        summary: 'Convertir video a MP3',
        description: 'Sube un archivo de video y recibe el audio convertido en MP3.'
    })
    @ApiConsumes('multipart/form-data')
    @ApiBody({
        schema: {
            type: 'object',
            properties: {
                file: {
                    type: 'string',
                    format: 'binary',
                },
            },
        },
    })
    @ApiOkResponse({
        description: 'Archivo de audio MP3 convertido.',
        content: {
            'audio/mpeg': {
                schema: {
                    type: 'string',
                    format: 'binary',
                },
            },
        },
    })
    async convertToMp3(
        @UploadedFile() file: Express.Multer.File,
        @Res() res: express.Response,
        @Headers('x-trace-id') traceId: string
    ) {
        if (!file) {
            throw new BadRequestException('File is required');
        }

        try {
            const filename = `converted_${Date.now()}.mp3`;

            res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
            res.setHeader('Content-Type', 'audio/mpeg');

            const audioStream = await this.converterService.convertBufferToMp3(file.buffer, traceId);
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
                res.status(500).send('Error al iniciar la conversión');
            }
        }
    }
    @Post('batch')
    @HttpCode(HttpStatus.OK)
    @IgnoreTransform()
    @UseInterceptors(FilesInterceptor('files', 10)) // Max 10 files
    @ApiOperation({
        summary: 'Batch convert videos to MP3',
        description: 'Upload multiple video files and receive a ZIP containing converted MP3s.'
    })
    @ApiConsumes('multipart/form-data')
    @ApiBody({
        schema: {
            type: 'object',
            properties: {
                files: {
                    type: 'array',
                    items: {
                        type: 'string',
                        format: 'binary',
                    },
                },
            },
        },
    })
    @ApiOkResponse({
        description: 'ZIP file containing MP3 audio files.',
        content: {
            'application/zip': {
                schema: {
                    type: 'string',
                    format: 'binary',
                },
            },
        },
    })
    async convertBatch(
        @UploadedFiles() files: Array<Express.Multer.File>,
        @Res() res: express.Response,
        @Headers('x-trace-id') traceId: string
    ) {
        if (!files || files.length === 0) {
            throw new BadRequestException('Files are required');
        }

        const archive = await this.converterService.convertBatch(files, traceId);

        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Disposition', `attachment; filename="batch_conversion_${Date.now()}.zip"`);

        archive.pipe(res);
    }
}
