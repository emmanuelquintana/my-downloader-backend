import { Injectable, Logger, InternalServerErrorException, BadRequestException } from '@nestjs/common';
import * as fs from 'fs-extra';
import * as path from 'path';
import * as os from 'os';
import ffmpeg from 'fluent-ffmpeg';
import ffmpegPath from 'ffmpeg-static';
import { path as ffprobePath } from 'ffprobe-static';
import { v4 as uuidv4 } from 'uuid';

if (ffmpegPath) {
    ffmpeg.setFfmpegPath(ffmpegPath);
}
if (ffprobePath) {
    ffmpeg.setFfprobePath(ffprobePath);
}

@Injectable()
export class MergerService {
    private readonly logger = new Logger(MergerService.name);
    private readonly tempDir = path.join(os.tmpdir(), 'merger-app');

    constructor() {
        fs.ensureDirSync(this.tempDir);
    }

    async mergeFiles(files: Express.Multer.File[], format: 'mp3' | 'mp4', traceId?: string): Promise<string> {
        const jobId = uuidv4();
        const jobDir = path.join(this.tempDir, jobId);

        try {
            await fs.ensureDir(jobDir);
            this.logger.log(`[TraceID: ${traceId || 'N/A'}] Starting merge job ${jobId} for ${files.length} files. Format: ${format}`);

            // 1. Write input files to disk
            const inputPaths: string[] = [];
            for (let i = 0; i < files.length; i++) {
                const file = files[i];
                // Preserve extension or default
                const originalExt = path.extname(file.originalname) || `.${format}`;
                const tempFilePath = path.join(jobDir, `input_${i}${originalExt}`);
                await fs.writeFile(tempFilePath, file.buffer);
                inputPaths.push(tempFilePath);
            }

            const outputFilename = `merged_output.${format}`;
            const outputPath = path.join(jobDir, outputFilename);

            // 2. Build FFmpeg command with Complex Filter (Robust for mixed formats)
            return new Promise((resolve, reject) => {
                const command = ffmpeg();

                inputPaths.forEach(input => {
                    command.input(input);
                });

                // Prepare filter for N inputs
                // Optimized for Audio Only (MP3) as requested
                // This extracts audio from any input (mp3 or mp4) and merges it.

                let filterString = '';
                const numFiles = inputPaths.length;

                // For mp3 audio only
                for (let i = 0; i < numFiles; i++) {
                    filterString += `[${i}:a]`;
                }
                filterString += `concat=n=${numFiles}:v=0:a=1[outa]`;

                command
                    .complexFilter(filterString)
                    .outputOptions(['-map [outa]'])
                    .audioCodec('libmp3lame')
                    .audioBitrate('192k'); // Good default quality

                command
                    .on('start', (cmd) => {
                        this.logger.log(`[TraceID: ${traceId || 'N/A'}] Ffmpeg Command: ${cmd}`);
                    })
                    .on('stderr', (stderrLine) => {
                        // Log only errors or warnings to avoid spam, or just debug
                        // this.logger.debug(`[TraceID: ${traceId || 'N/A'}] Ffmpeg Stderr: ${stderrLine}`);
                    })
                    .on('error', (err, stdout, stderr) => {
                        this.logger.error(`[TraceID: ${traceId || 'N/A'}] FFmpeg Merge Error: ${err.message}`);
                        this.logger.error(`[TraceID: ${traceId || 'N/A'}] FFmpeg Stderr: ${stderr}`);
                        reject(new InternalServerErrorException('Error merging files'));
                    })
                    .on('end', () => {
                        this.logger.log(`[TraceID: ${traceId || 'N/A'}] Merge successful: ${outputPath}`);
                        resolve(outputPath);
                    })
                    .save(outputPath);
            });

        } catch (error) {
            // Clean up immediately on error (except the jobDir cleanup which might happen in controller)
            this.logger.error(`[TraceID: ${traceId || 'N/A'}] Unexpected error in merge service: ${error.message}`);
            // Attempt cleanup
            // await fs.remove(jobDir); 
            throw error;
        }
    }

    async cleanup(filePath: string) {
        try {
            // filePath is .../jobId/merged_output.EXT
            // We want to delete the whole jobDir (.../jobId)
            const jobDir = path.dirname(filePath);
            await fs.remove(jobDir);
            this.logger.log(`Cleaned up temp directory: ${jobDir}`);
        } catch (error) {
            this.logger.error(`Failed to cleanup temp files: ${error.message}`);
        }
    }
}
