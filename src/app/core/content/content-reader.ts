import { Injectable } from '@angular/core';

/**
 * 讀取 .generated/public/content 底下的 JSON。
 * 瀏覽器用 fetch；預渲染時改用讀檔版（content-reader.server.ts），不需要開伺服器。
 */
export abstract class ContentReader {
  abstract read<T>(path: string): Promise<T>;
}

@Injectable()
export class FetchContentReader extends ContentReader {
  async read<T>(path: string): Promise<T> {
    const res = await fetch(`/content/${path}`);
    if (!res.ok) throw new Error(`${res.status} /content/${path}`);
    return res.json() as Promise<T>;
  }
}
