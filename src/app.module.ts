import { Module } from '@nestjs/common';
import { DownloadModule } from './modules/download/download.module';
import { ConverterModule } from './modules/converter/converter.module';
import { MergerModule } from './modules/merger/merger.module';

@Module({
  imports: [DownloadModule, ConverterModule, MergerModule],
  controllers: [], // Vacío
  providers: [],   // Vacío
})
export class AppModule { }