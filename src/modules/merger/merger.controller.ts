import { Controller, Post, UseInterceptors, UploadedFiles, Res, BadRequestException, Body, Headers, HttpCode, HttpStatus } from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiConsumes, ApiBody, ApiOkResponse } from '@nestjs/swagger';
import { MergerService } from './merger.service';
import * as express from 'express';
import * as fs from 'fs';

@ApiTags('Merger')
@Controller({
    path: 'merger',
    version: '1',
})
export class MergerController {
    constructor(private readonly mergerService: MergerService) { }

    @Post('merge')
    @HttpCode(HttpStatus.OK)
    @UseInterceptors(FilesInterceptor('files', 10, {
        fileFilter: (req, file, cb) => {
            if (file.mimetype.startsWith('audio/') || file.mimetype.startsWith('video/')) {
                cb(null, true);
            } else {
                cb(new BadRequestException(`Unsupported file type: ${file.mimetype}. Only audio and video files are allowed.`), false);
            }
        }
    })) // Max 10 files, filter audio/video only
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
                    description: 'List of files to merge (min 2)'
                }
            },
            required: ['files']
        },
    })
    async mergeFiles(
        @UploadedFiles() files: Array<Express.Multer.File>,
        @Res() res: express.Response,
        @Headers('x-trace-id') traceId: string
    ) {
        if (!files || files.length < 2) {
            throw new BadRequestException('At least 2 files are required for merging');
        }

        // Always mp3 as requested
        const targetFormat = 'mp3';

        try {
            // Note: service now ignores 'format' arg or assumes mp3 internal logic
            const outputPath = await this.mergerService.mergeFiles(files, targetFormat, traceId);

            res.setHeader('Content-Type', 'audio/mpeg');
            res.setHeader('Content-Disposition', `attachment; filename="merged_${Date.now()}.${targetFormat}"`);

            // Stream file to response
            const stream = fs.createReadStream(outputPath);
            stream.pipe(res);

            stream.on('end', async () => {
                // Cleanup after sending
                await this.mergerService.cleanup(outputPath);
            });

            stream.on('error', async (err) => {
                console.error(`[TraceID: ${traceId}] Error streaming merged file:`, err);
                await this.mergerService.cleanup(outputPath);
            });

        } catch (error) {
            // Error handling is mostly done in service, but if it bubbles up
            console.error(`[TraceID: ${traceId}] Controller Merge Error:`, error);
            if (!res.headersSent) {
                res.status(500).send('Error merging files');
            }
        }
    }
}
