import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DownloadModule } from './modules/download/download.module';
import { ConverterModule } from './modules/converter/converter.module';
import { MergerModule } from './modules/merger/merger.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    DownloadModule,
    ConverterModule,
    MergerModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule { }