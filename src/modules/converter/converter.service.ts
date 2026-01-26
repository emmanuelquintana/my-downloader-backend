import { Injectable, Logger, InternalServerErrorException } from '@nestjs/common';
import { Readable, PassThrough } from 'stream';
import ffmpeg from 'fluent-ffmpeg';
import ffmpegPath from 'ffmpeg-static';
import * as archiver from 'archiver';

if (ffmpegPath) {
    ffmpeg.setFfmpegPath(ffmpegPath);
}

@Injectable()
export class ConverterService {
    private readonly logger = new Logger(ConverterService.name);

    convertBufferToMp3(buffer: Buffer, traceId?: string, options?: { bitrate?: string; sampleRate?: number }): Promise<Readable> {
        return new Promise((resolve, reject) => {
            const stream = new Readable();
            stream.push(buffer);
            stream.push(null);

            const outputStream = new PassThrough();

            let command = ffmpeg(stream)
                .toFormat('mp3');

            if (options?.bitrate) {
                command = command.audioBitrate(options.bitrate + 'k');
            }

            if (options?.sampleRate) {
                command = command.audioFrequency(options.sampleRate);
            }

            command
                .on('error', (err) => {
                    this.logger.error(`[TraceID: ${traceId || 'N/A'}] FFmpeg Conversion Error: ${err.message}`);
                    reject(new InternalServerErrorException('Error during file conversion'));
                })
                .on('start', (commandLine) => {
                    this.logger.log(`[TraceID: ${traceId || 'N/A'}] Spawned Ffmpeg with command: ${commandLine}`);
                    resolve(outputStream);
                })
                .pipe(outputStream, { end: true });
        });
    }

    async convertBatch(files: Express.Multer.File[], traceId?: string, settings?: Record<string, { bitrate?: string; sampleRate?: number }>): Promise<any> {
        this.logger.log(`[TraceID: ${traceId || 'N/A'}] Starting batch conversion for ${files.length} files`);

        const archive = archiver.create('zip', {
            zlib: { level: 9 }
        });

        for (let i = 0; i < files.length; i++) {
            const file = files[i];
            const originalName = file.originalname.replace(/\.[^/.]+$/, "");

            const fileSettings = settings ? settings[file.originalname] : undefined;

            if (settings && !fileSettings) {
                this.logger.warn(`[TraceID: ${traceId || 'N/A'}] No settings found for file: "${file.originalname}". Available keys: ${Object.keys(settings).join(', ')}`);
            }
            const bitrate = fileSettings?.bitrate || '192';
            const sampleRate = fileSettings?.sampleRate || 44100;

            const filename = `${originalName}_${bitrate}kbps_${sampleRate}Hz.mp3`;

            try {
                this.logger.log(`[TraceID: ${traceId || 'N/A'}] Converting file ${i + 1}/${files.length}: ${file.originalname}`);

                const audioStream = await this.convertBufferToMp3(file.buffer, traceId, fileSettings);

                archive.append(audioStream, { name: filename });

            } catch (error) {
                this.logger.error(`[TraceID: ${traceId || 'N/A'}] Error converting file ${file.originalname}: ${error.message}`);
                archive.append(Buffer.from(`Error converting file: ${file.originalname}\nError: ${error.message}`), { name: `error_${filename}.txt` });
            }
        }

        archive.finalize();
        return archive;
    }
}
