const SHARE_TAG = /<meta (?:name="(?:description|twitter:[^"]*)"|property="og:[^"]*")[^>]*>/g;
const CHARSET = /<meta charset="[^"]*"\s*\/?>/;

/** 把描述、og:*、twitter:* 搬到 charset 後面，其他內容的順序不變 */
export function hoistShareTags(html) {
  const end = html.indexOf('</head>');
  const head = html.slice(0, end);
  const tags = head.match(SHARE_TAG);
  if (end < 0 || !tags || !CHARSET.test(head)) return html;
  return (
    head.replace(SHARE_TAG, '').replace(CHARSET, (charset) => charset + tags.join('')) +
    html.slice(end)
  );
}
