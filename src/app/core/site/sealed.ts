/**
 * 封起來的文字：不想讓人一眼在 repo 裡看到的東西（例如許願籤），
 * 編碼成一份一個檔案（public/<資料夾>/<雜湊>.bin），要用的時候才下載、在瀏覽器解開。
 * 這是遮住不讓人一眼看到，不是加密保護：會自己解碼的人，就當他贏了。
 * 編碼：許願籤用 scripts/build-wishes.mjs，其他用 scripts/seal.mjs。
 */
async function sha256(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
}

const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/** 檔案放在哪（雜湊，看不出是什麼） */
export async function sealedFile(dir: string, salt: string, id: string): Promise<string> {
  return `/${dir}/${hex(await sha256(`${salt}|name|${id}`)).slice(0, 24)}.bin`;
}

export async function openSealed<T>(dir: string, salt: string, id: string): Promise<T> {
  const res = await fetch(await sealedFile(dir, salt, id));
  if (!res.ok) throw new Error(`封起來的檔案載入失敗 ${res.status}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  const key = await crypto.subtle.importKey(
    'raw',
    (await sha256(`${salt}|key|${id}`)) as BufferSource,
    'AES-GCM',
    false,
    ['decrypt'],
  );
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: bytes.slice(0, 12) },
    key,
    bytes.slice(12),
  );
  return JSON.parse(new TextDecoder().decode(plain)) as T;
}
