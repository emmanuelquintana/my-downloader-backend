// src/common/decorators/ignore-transform.decorator.ts
import { SetMetadata } from '@nestjs/common';

export const IGNORE_TRANSFORM_KEY = 'ignoreTransform';
export const IgnoreTransform = () => SetMetadata(IGNORE_TRANSFORM_KEY, true);