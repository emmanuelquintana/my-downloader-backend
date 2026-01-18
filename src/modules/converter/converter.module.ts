import { Module } from '@nestjs/common';
import { ConverterController } from './converter.controller';
import { ConverterService } from './converter.service';
import { AudioSettingsController } from './audio-settings.controller';

@Module({
    controllers: [ConverterController, AudioSettingsController],
    providers: [ConverterService],
})
export class ConverterModule { }
