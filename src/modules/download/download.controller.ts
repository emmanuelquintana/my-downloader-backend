
import { Controller, Get, Query, HttpCode, HttpStatus, Res, BadRequestException, Headers, Post, Body } from '@nestjs/common';
import * as express from 'express';
import { ApiTags, ApiOperation, ApiOkResponse, ApiBadRequestResponse, ApiInternalServerErrorResponse, ApiResponse, ApiBody } from '@nestjs/swagger';
import { DownloadService } from './download.service';
import { GetVideoInfoDto } from './dto/get-video-info.dto';
import { BatchDownloadDto } from './dto/batch-download.dto';
import { SingleDownloadDto } from './dto/single-download.dto';
import { IgnoreTransform } from '../../common/decorators/ignore-transform.decorator';

@ApiTags('Downloader')
@Controller({
    path: 'downloader',
    version: '1',
})
export class DownloadController {
    constructor(private readonly downloadService: DownloadService) { }

    @Get('metadata')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({
        summary: 'Obtener metadatos del video',
        description: 'Recupera título, thumbnail y formatos disponibles de una URL pública.'
    })
    @ApiOkResponse({
        description: 'Metadatos recuperados exitosamente.',
        type: ApiResponse
    })
    @ApiBadRequestResponse({ description: 'URL inválida o video no encontrado.' })
    @ApiInternalServerErrorResponse({ description: 'Error de conexión con el proveedor.' })
    async getVideoMetadata(
        @Query() query: GetVideoInfoDto,
        @Headers('x-trace-id') traceId: string
    ) {
        return await this.downloadService.getVideoInfo(query.url, traceId);
    }

    @Post('stream')
    @HttpCode(HttpStatus.OK)
    @IgnoreTransform() // Evita JSON Wrapper
    @ApiOperation({
        summary: 'Descargar stream de video/audio',
        description: 'Descarga el video (mp4) o audio (mp3) según configuración.'
    })
    @ApiBody({ type: SingleDownloadDto })
    @ApiOkResponse({
        description: 'Archivo de stream.',
        content: {
            'video/mp4': { schema: { type: 'string', format: 'binary' } },
            'audio/mpeg': { schema: { type: 'string', format: 'binary' } }
        },
    })
    async getVideoStream(
        @Body() body: SingleDownloadDto,
        @Res() res: express.Response,
        @Headers('x-trace-id') traceId: string
    ) {
        const { url, type = 'video', quality } = body;
        if (!url) throw new BadRequestException('URL requerida');

        try {
            // 1. Obtenemos info rápida para sacar el título real
            const info = await this.downloadService.getVideoInfo(url, traceId);
            const safeTitle = info.title.replace(/[^a-zA-Z0-9 \-_]/g, "").trim().substring(0, 50) || 'download';

            if (type === 'audio') {
                // --- AUDIO FLOW ---
                const filename = `${safeTitle}.mp3`;
                res.setHeader('Content-Disposition', `attachment; filename = "${filename}"`);
                res.setHeader('Content-Type', 'audio/mpeg');

                const audioStream = await this.downloadService.getAudioStream(url, traceId);
                audioStream.pipe(res);

                audioStream.on('close', () => {
                    // Temp file cleanup is handled in service stream close
                });

                audioStream.on('error', (err) => {
                    console.error(`[TraceID: ${traceId}] Error stream audio: `, err);
                    if (!res.headersSent) res.status(500).send('Error generating audio stream');
                    res.end();
                });

            } else {
                // --- VIDEO FLOW ---
                const filename = `${safeTitle}.mp4`;
                res.setHeader('Content-Disposition', `attachment; filename = "${filename}"`);
                res.setHeader('Content-Type', 'video/mp4');

                // Pass quality to service
                const videoStream = await this.downloadService.getVideoStream(url, traceId, quality);
                videoStream.pipe(res);

                videoStream.on('error', (err) => {
                    console.error('Error en el stream:', err);
                    if (!res.headersSent) res.status(500).send('Error generating stream');
                    res.end();
                });
            }

        } catch (error) {
            console.error('Error al preparar descarga:', error);
            if (!res.headersSent) {
                res.status(500).send('Error al iniciar la descarga');
            }
        }
    }

    @Get('stream/audio')
    @HttpCode(HttpStatus.OK)
    @IgnoreTransform()
    @ApiOperation({
        summary: 'Descargar audio del video (MP3)',
        description: 'Extrae el audio y lo devuelve en formato MP3 (best quality).'
    })
    @ApiOkResponse({
        description: 'Archivo de audio MP3.',
        content: {
            'audio/mpeg': {
                schema: {
                    type: 'string',
                    format: 'binary',
                },
            },
        },
    })
    async getAudioStream(
        @Query() query: GetVideoInfoDto,
        @Res() res: express.Response,
        @Headers('x-trace-id') traceId: string
    ) {
        const url = query.url;
        if (!url) throw new BadRequestException('URL requerida');

        try {
            // 1. Obtenemos info para el título
            const info = await this.downloadService.getVideoInfo(url, traceId);
            const safeTitle = info.title.replace(/[^a-zA-Z0-9 \-_]/g, "").trim().substring(0, 50);
            const filename = `${safeTitle}.mp3`;

            res.setHeader('Content-Disposition', `attachment; filename = "${filename}"`);
            res.setHeader('Content-Type', 'audio/mpeg');

            const audioStream = await this.downloadService.getAudioStream(url, traceId);
            audioStream.pipe(res);

            audioStream.on('error', (err) => {
                console.error(`[TraceID: ${traceId}] Error stream audio: `, err);
                if (!res.headersSent) {
                    res.status(500).send('Error generating audio stream');
                }
                res.end();
            });

        } catch (error) {
            console.error(`[TraceID: ${traceId}] Error init audio download: `, error);
            if (!res.headersSent) {
                res.status(500).send('Error al iniciar la descarga de audio');
            }
        }
    }


    @Post('batch')
    @IgnoreTransform()
    @ApiOperation({ summary: 'Batch download videos as ZIP' })
    @ApiBody({ type: BatchDownloadDto })
    @ApiResponse({ status: 200, description: 'ZIP file containing videos.' })
    async downloadBatch(
        @Body() body: BatchDownloadDto,
        @Res() res: express.Response,
        @Headers('x-trace-id') traceId: string
    ) {
        const archive = await this.downloadService.downloadBatch(body.items, traceId);

        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Disposition', `attachment; filename="batch_download_${Date.now()}.zip"`);

        archive.pipe(res);
    }
}