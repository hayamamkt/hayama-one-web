import type { Lang } from '../../core/i18n/langs';
import type { RequestKind } from '../../core/site/requests';

export interface DeleteDataText {
  title: string;
  lead: string;
  here: {
    title: string;
    text: string;
    button: string;
    working: string;
    done: string;
    failed: string;
  };
  resident: { title: string; text: string };
  form: {
    title: string;
    text: string;
    kind: string;
    kinds: Readonly<Record<RequestKind, string>>;
    initials: string;
    note: string;
    /** 說明那格的提示，照選的東西換 */
    hints: Readonly<Record<RequestKind, string>>;
    contact: string;
    contactHint: string;
    send: string;
    sending: string;
    sent: string;
    limit: string;
    failed: string;
    needInitials: string;
    needNote: string;
    keep: string;
  };
  privacy: string;
}

export const DELETE_DATA: Readonly<Record<Lang, DeleteDataText>> = {
  'zh-tw': {
    title: '刪除我的資料',
    lead: '大部分的東西你自己就能馬上刪掉。刪不到的，填下面的表單，我來刪。',
    here: {
      title: '用這台裝置留下的',
      text: '秒數牌和騎過的身影，按一下就從島上收回。照片、照片書和吊飾不受影響。',
      button: '收回牌子和身影',
      working: '收回中…',
      done: '收回了，這台裝置在島上沒有留下東西。',
      failed: '現在收不回來，等一下再試試。',
    },
    resident: {
      title: '有島民證的',
      text: '到碼頭的吊飾小舖打開島民證，最下面有「登出或註銷」。註銷會把雲端的存檔、牌子、身影和登入資料一起刪掉。',
    },
    form: {
      title: '自己刪不到的，請我刪',
      text: '換了手機、清掉瀏覽資料，或 Google 帳號進不去了，就填這張。一天可以送一份。',
      kind: '想刪什麼',
      kinds: {
        plate: '秒數牌',
        ride: '騎過的身影',
        resident: '島民證',
        letter: '寄到部屋的信',
        other: '其他，或想問問題',
      },
      initials: '牌子上的 3 個字元',
      note: '說明',
      hints: {
        plate: '牌子上的秒數，或大概哪天掛的，讓我不會刪錯塊',
        ride: '大概哪天、幾點留的，騎士穿什麼',
        resident: '證件上的 3 個字元，和登不進去的原因',
        letter: '信上的名字，大概哪天寄的',
        other: '想刪什麼，或想問什麼',
      },
      contact: '怎麼聯絡你（可以不填）',
      contactHint: '想收到回覆再填信箱。刪島民證時我要確認是你本人，請填登入用的那個信箱',
      send: '送出',
      sending: '送出中…',
      sent: '收到了，我看到就會處理。',
      limit: '今天已經送過一份了，明天再來。',
      failed: '現在送不出去，等一下再試試。',
      needInitials: '請填牌子上的 3 個字元。',
      needNote: '請寫一下說明，我才找得到。',
      keep: '這張表單只有我看得到，處理完就刪掉。',
    },
    privacy: '島上會存哪些東西，看隱私權說明',
  },
  en: {
    title: 'Delete my data',
    lead: 'You can delete most things yourself, right away. For anything you can’t reach, fill in the form below and I’ll delete it.',
    here: {
      title: 'Left from this device',
      text: 'One press takes your time plate and ride trace off the island. Your photos, photo book and charms stay as they are.',
      button: 'Take back my plate and trace',
      working: 'Taking them back…',
      done: 'Done. Nothing from this device is left on the island.',
      failed: 'That didn’t work just now. Please try again in a bit.',
    },
    resident: {
      title: 'If you have an Islander Card',
      text: 'Open your card at the charm shop on the dock. “Sign out or give up the card” is at the bottom. Giving it up deletes your cloud save, plate, ride trace and sign-in together.',
    },
    form: {
      title: 'Can’t delete it yourself? Ask me',
      text: 'Use this if you changed phones, cleared your browser, or can’t get into your Google account anymore. You can send one a day.',
      kind: 'What should I delete?',
      kinds: {
        plate: 'Time plate',
        ride: 'Ride trace',
        resident: 'Islander Card',
        letter: 'Letter to the mailbox',
        other: 'Something else, or a question',
      },
      initials: 'The 3 characters on the plate',
      note: 'Details',
      hints: {
        plate:
          'The time on the plate, or roughly when you hung it, so I don’t delete the wrong one',
        ride: 'Roughly what day and time you left it, and what your rider was wearing',
        resident: 'The 3 characters on the card, and why you can’t sign in',
        letter: 'The name on the letter, and roughly what day you sent it',
        other: 'What you’d like deleted, or what you’d like to ask',
      },
      contact: 'How to reach you (optional)',
      contactHint:
        'Leave an email only if you’d like a reply. For an Islander Card I need to check it’s really yours, so use the email you signed in with',
      send: 'Send',
      sending: 'Sending…',
      sent: 'Got it. I’ll take care of it when I see it.',
      limit: 'You’ve already sent one today. Please come back tomorrow.',
      failed: 'It couldn’t be sent just now. Please try again in a bit.',
      needInitials: 'Please enter the 3 characters on the plate.',
      needNote: 'Please add a few details so I can find it.',
      keep: 'Only I can read this form, and I delete it once it’s handled.',
    },
    privacy: 'See what the island stores on the privacy page',
  },
  ja: {
    title: 'データを消す',
    lead: 'ほとんどのものは、自分ですぐに消せます。自分で消せないものは、下のフォームで知らせてもらえれば私が消します。',
    here: {
      title: 'この端末から残したもの',
      text: 'ボタンひとつで、タイム札と走った姿を島から外せます。写真、写真帳、チャームはそのままです。',
      button: '札と走った姿を外す',
      working: '外しています…',
      done: '外しました。この端末から島に残したものはもうありません。',
      failed: '今は外せませんでした。少し待ってからもう一度どうぞ。',
    },
    resident: {
      title: '島民証がある場合',
      text: '船着き場のチャーム屋さんで島民証を開くと、いちばん下に「ログアウト・返納」があります。返納すると、クラウドの保存内容、札、走った姿、ログイン情報がまとめて消えます。',
    },
    form: {
      title: '自分で消せないものは、私が消します',
      text: 'スマホを替えた、閲覧データを消した、Google アカウントに入れなくなった、というときに使ってください。送れるのは 1 日 1 通です。',
      kind: '消したいもの',
      kinds: {
        plate: 'タイム札',
        ride: '走った姿',
        resident: '島民証',
        letter: '郵便受けへの手紙',
        other: 'そのほか・質問',
      },
      initials: '札の 3 文字',
      note: '説明',
      hints: {
        plate: '札のタイムか、掛けた日のめやす。まちがえて別の札を消さないためです',
        ride: '残した日と時間のめやす、ライダーの服装',
        resident: '島民証の 3 文字と、ログインできない理由',
        letter: '手紙の名前と、出した日のめやす',
        other: '消したいもの、聞きたいこと',
      },
      contact: '連絡先（書かなくても大丈夫）',
      contactHint:
        '返事がほしいときだけメールアドレスをどうぞ。島民証は本人か確かめたいので、ログインに使ったアドレスを書いてください',
      send: '送る',
      sending: '送っています…',
      sent: '受け取りました。見つけしだい対応します。',
      limit: '今日はもう 1 通受け取っています。また明日どうぞ。',
      failed: '今は送れませんでした。少し待ってからもう一度どうぞ。',
      needInitials: '札の 3 文字を入れてください。',
      needNote: '見つけられるように、説明を少し書いてください。',
      keep: 'このフォームを読めるのは私だけで、対応が終わったら消します。',
    },
    privacy: '島に何が保存されるかは、プライバシーについてをどうぞ',
  },
};
