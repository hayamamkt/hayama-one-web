import { Injectable } from '@angular/core';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ContentReader } from './content-reader';

/** 預渲染時直接讀 build-content 的產物（建置時的工作目錄就是專案根目錄） */
@Injectable()
export class FileContentReader extends ContentReader {
  async read<T>(path: string): Promise<T> {
    const file = join(process.cwd(), '.generated', 'public', 'content', path);
    return JSON.parse(await readFile(file, 'utf8')) as T;
  }
}
