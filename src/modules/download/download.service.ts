import { Injectable, BadRequestException, InternalServerErrorException, Logger } from '@nestjs/common';
import { spawn } from 'child_process';
import * as path from 'path';
import * as fs from 'fs';
import * as archiver from 'archiver';
import { PassThrough } from 'stream'; // Import PassThrough for the zip stream

import youtubedl from 'youtube-dl-exec';
import ffmpegPath from 'ffmpeg-static';



@Injectable()
export class DownloadService {
    private readonly logger = new Logger(DownloadService.name);

    async getVideoInfo(url: string, traceId?: string) {
        if (!url) throw new BadRequestException('La URL es requerida');

        this.logger.log(`[TraceID: ${traceId || 'N/A'}] Procesando URL: ${url}`);

        try {
            // Ejecutamos el comando para obtener JSON sin descargar
            const output = await youtubedl(url, {
                dumpSingleJson: true,
                noWarnings: true,
                noCheckCertificates: true,
                preferFreeFormats: true,
                youtubeSkipDashManifest: true,
            });

            if (typeof output === 'string') {
                throw new InternalServerErrorException('Invalid output format from youtube-dl');
            }

            // Mapeamos y filtramos la respuesta
            return {
                id: output.id,
                title: output.title,
                description: output.description ? output.description.substring(0, 100) + '...' : '',
                thumbnail: output.thumbnail,
                uploader: output.uploader,
                duration: this.formatDuration(output.duration),
                original_url: output.webpage_url,
                platform: output.extractor_key,
                formats: this.filterFormats(output.formats)
            };

        } catch (error) {
            this.logger.error(`[TraceID: ${traceId || 'N/A'}] Error al procesar video: ${error.message}`);
            if (error.message.includes('videoid') || error.message.includes('Incomplete YouTube ID')) {
                throw new BadRequestException('URL inválida o video no encontrado.');
            }
            throw new InternalServerErrorException('Error al comunicarse con el proveedor de video.');
        }
    }

    private filterFormats(formats: any[]) {
        if (!formats) return [];

        return formats
            .filter(f =>
                f.ext === 'mp4' &&
                f.acodec !== 'none' &&
                f.vcodec !== 'none'
            )
            .map(f => ({
                format_id: f.format_id,
                resolution: `${f.height}p`,
                width: f.width,
                height: f.height,
                filesize: f.filesize ? (f.filesize / 1024 / 1024).toFixed(2) + ' MB' : 'N/A',
                url: f.url
            }))
            .sort((a, b) => {
                const heightA = parseInt(a.resolution) || 0;
                const heightB = parseInt(b.resolution) || 0;
                return heightB - heightA;
            })
            .slice(0, 3);
    }

    private formatDuration(seconds: number): string {
        if (!seconds) return '00:00';
        const date = new Date(0);
        date.setSeconds(seconds);
        return date.toISOString().substr(14, 5);
    }

    // --- MÉTODO ACTUALIZADO PARA STREAMING (TEMP FILE) ---
    async getVideoStream(url: string, traceId?: string, quality?: string): Promise<any> {
        if (!url) throw new BadRequestException('URL requerida');

        const ytDlpPath = path.join(process.cwd(), 'node_modules', 'youtube-dl-exec', 'bin', 'yt-dlp.exe');
        if (!fs.existsSync(ytDlpPath)) {
            throw new InternalServerErrorException('yt-dlp binary not found');
        }
        if (!ffmpegPath) {
            throw new InternalServerErrorException('ffmpeg binary not found');
        }

        // Generate temp file path
        const tempId = Math.random().toString(36).substring(7);
        const tempFilePath = path.join(process.cwd(), 'temp', `${tempId}.mp4`);

        // Ensure temp dir exists
        const tempDir = path.dirname(tempFilePath);
        if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

        // Determine format based on quality
        let formatSelector = 'best[ext=mp4][protocol!*=m3u8]'; // Default

        if (quality) {
            switch (quality) {
                case '1080p':
                    formatSelector = 'bestvideo[height<=1080][ext=mp4][vcodec^=avc]+bestaudio[ext=m4a]/best[height<=1080][ext=mp4][vcodec^=avc]/best[height<=1080][ext=mp4]';
                    break;
                case '720p':
                    formatSelector = 'bestvideo[height<=720][ext=mp4][vcodec^=avc]+bestaudio[ext=m4a]/best[height<=720][ext=mp4][vcodec^=avc]/best[height<=720][ext=mp4]';
                    break;
                case '480p':
                    formatSelector = 'bestvideo[height<=480][ext=mp4][vcodec^=avc]+bestaudio[ext=m4a]/best[height<=480][ext=mp4][vcodec^=avc]/best[height<=480][ext=mp4]';
                    break;
                case '360p':
                    formatSelector = 'bestvideo[height<=360][ext=mp4][vcodec^=avc]+bestaudio[ext=m4a]/best[height<=360][ext=mp4][vcodec^=avc]/best[height<=360][ext=mp4]';
                    break;
                case 'best':
                    formatSelector = 'bestvideo[ext=mp4][vcodec^=avc]+bestaudio[ext=m4a]/best[ext=mp4][vcodec^=avc]/best[ext=mp4]';
                    break;
                default:
                    formatSelector = `${quality}+bestaudio[ext=m4a]/${quality}/best[ext=mp4]/best`;
                    break;
            }
        }

        const args = [
            url,
            '-f', formatSelector,
            '-o', tempFilePath, // Output to file
            '--ffmpeg-location', ffmpegPath,
            '--no-check-certificates',
            '--no-cache-dir',
            '--user-agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            '--referer', 'https://www.youtube.com/',
            '--js-runtimes', 'node'
        ];

        this.logger.log(`[TraceID: ${traceId || 'N/A'}] Downloading to temp: ${tempFilePath} with args: ${args.join(' ')}`);

        return new Promise((resolve, reject) => {
            const command = spawn(ytDlpPath, args);

            command.stderr.on('data', (data) => {
                // Optional: log progress if needed, but reduce noise
                // this.logger.debug(`[TraceID: ${traceId}] ${data.toString()}`);
            });

            command.on('close', (code) => {
                if (code === 0 && fs.existsSync(tempFilePath)) {
                    this.logger.log(`[TraceID: ${traceId || 'N/A'}] Download complete. Streaming file.`);
                    const fileStream = fs.createReadStream(tempFilePath);

                    // Cleanup on stream end/error
                    fileStream.on('close', () => {
                        this.logger.log(`[TraceID: ${traceId}] Deleting temp file: ${tempFilePath}`);
                        fs.unlink(tempFilePath, (err) => {
                            if (err) this.logger.error(`Error deleting temp file ${tempFilePath}: ${err}`);
                        });
                    });

                    resolve(fileStream);
                } else {
                    this.logger.error(`[TraceID: ${traceId || 'N/A'}] Download failed with code ${code}`);
                    reject(new InternalServerErrorException('Download process failed'));
                }
            });

            command.on('error', (err) => {
                this.logger.error(`[TraceID: ${traceId}] Process error: ${err}`);
                reject(err);
            });
        });
    }

    // --- NUEVO MÉTODO PARA AUDIO (Temp File) ---
    async getAudioStream(url: string, traceId?: string): Promise<any> {
        if (!url) throw new BadRequestException('URL requerida');

        const ytDlpPath = path.join(process.cwd(), 'node_modules', 'youtube-dl-exec', 'bin', 'yt-dlp.exe');
        if (!fs.existsSync(ytDlpPath)) {
            throw new InternalServerErrorException('yt-dlp binary not found');
        }
        if (!ffmpegPath) {
            throw new InternalServerErrorException('ffmpeg binary not found');
        }

        const tempId = Math.random().toString(36).substring(7);
        const tempFilePath = path.join(process.cwd(), 'temp', `${tempId}.mp3`);

        const tempDir = path.dirname(tempFilePath);
        if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

        const args = [
            url,
            '-x',
            '--audio-format', 'mp3',
            '--audio-quality', '0',
            '-o', tempFilePath,
            '--ffmpeg-location', ffmpegPath,
            '--no-check-certificates',
            '--no-cache-dir',
            '--user-agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            '--referer', 'https://www.youtube.com/',
            '--js-runtimes', 'node'
        ];

        this.logger.log(`[TraceID: ${traceId || 'N/A'}] Downloading Audio to temp: ${tempFilePath}`);

        return new Promise((resolve, reject) => {
            const command = spawn(ytDlpPath, args);

            command.stderr.on('data', (data) => {
                // this.logger.debug(`[TraceID: ${traceId}] Audio Stderr: ${data.toString()}`);
            });

            command.on('close', (code) => {
                if (code === 0 && fs.existsSync(tempFilePath)) {
                    this.logger.log(`[TraceID: ${traceId || 'N/A'}] Audio Download complete. Streaming file.`);
                    const fileStream = fs.createReadStream(tempFilePath);

                    fileStream.on('close', () => {
                        this.logger.log(`[TraceID: ${traceId}] Deleting temp audio file: ${tempFilePath}`);
                        fs.unlink(tempFilePath, (err) => {
                            if (err) this.logger.error(`Error deleting temp file ${tempFilePath}: ${err}`);
                        });
                    });

                    resolve(fileStream);
                } else {
                    this.logger.error(`[TraceID: ${traceId || 'N/A'}] Audio Download failed with code ${code}`);
                    reject(new InternalServerErrorException('Audio Download process failed'));
                }
            });
        });
    }

    // --- BATCH DOWNLOAD (ZIP) ---
    // --- BATCH DOWNLOAD (ZIP) ---
    async downloadBatch(items: { url: string, type?: 'video' | 'audio', quality?: string }[], traceId?: string): Promise<any> {
        this.logger.log(`[TraceID: ${traceId || 'N/A'}] Starting batch download for ${items.length} items`);

        const archive = archiver.create('zip', {
            zlib: { level: 9 } // Compression level
        });

        // Loop through items
        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            const { url, type = 'video', quality } = item;

            try {
                // 1. Get metadata to have a nice filename
                const info = await this.getVideoInfo(url, traceId);
                const safeTitle = info.title.replace(/[^a-z0-9]/gi, '_').toLowerCase();

                let filename: string;
                let mediaStream;

                if (type === 'audio') {
                    filename = `${safeTitle}.mp3`;
                    this.logger.log(`[TraceID: ${traceId || 'N/A'}] Adding audio to zip: ${filename}`);
                    mediaStream = await this.getAudioStream(url, traceId);
                } else {
                    filename = `${safeTitle}.mp4`;
                    this.logger.log(`[TraceID: ${traceId || 'N/A'}] Adding video (${quality || 'default'}) to zip: ${filename}`);
                    mediaStream = await this.getVideoStream(url, traceId, quality);
                }

                // 3. Append to archive
                archive.append(mediaStream, { name: filename });

            } catch (error) {
                this.logger.error(`[TraceID: ${traceId || 'N/A'}] Failed to process ${url} for batch: ${error.message}`);
                archive.append(Buffer.from(`Error processing URL: ${url}\nError: ${error.message}`), { name: `error_${i}.txt` });
            }
        }

        archive.finalize();
        return archive;
    }
}

