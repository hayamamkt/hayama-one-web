import type { Lang } from '../i18n/langs';

type Text = Record<Lang, string>;

/**
 * 小島成長相簿：島長大的每一步，一個版本一張（陳列館置頂展廳）。
 * 順序是時間由舊到新，新的往最後面加。
 * 加一張的做法見 tools/island-growth/README.md。
 */
export interface Growth {
  /** 照片檔名（public/works/island-growth/<圖>.jpg） */
  image: string;
  /** YYYY-MM-DD（台北時間） */
  date: string;
  title: Text;
  desc: Text;
}

export const ISLAND_GROWTH: readonly Growth[] = [
  {
    image: '01-skeleton',
    date: '2026-12-09',
    title: {
      'zh-tw': '第一版：平面骨架',
      en: 'First version: a flat sketch',
      ja: '最初の版：平面の骨組み',
    },
    desc: {
      'zh-tw': '重新動工的第一個小時，幾個方塊、一條路和幾棟房子。',
      en: 'The first hour of the restart: a few blocks, a path and some houses.',
      ja: '作り直して最初の 1 時間。いくつかの箱と道と家だけ。',
    },
  },
  {
    image: '02-lowpoly',
    date: '2026-12-09',
    title: {
      'zh-tw': '站起來的低多邊形島',
      en: 'The low-poly island stands up',
      ja: '立ち上がったローポリの島',
    },
    desc: {
      'zh-tw': '升級成 Three.js 的 3D，島在同一天站了起來。',
      en: 'Upgraded to 3D with Three.js, the same day.',
      ja: 'Three.js の 3D になり、島が同じ日に立ち上がった。',
    },
  },
  {
    image: '03-blender',
    date: '2026-12-09',
    title: { 'zh-tw': '搬進 Blender', en: 'Moved into Blender', ja: 'Blender に引っ越し' },
    desc: {
      'zh-tw': '梯田地形、漸層的海，右下角多了小地圖。',
      en: 'Terraced terrain, a gradient sea, and a minimap in the corner.',
      ja: '段々畑の地形とグラデーションの海。隅にミニマップもできた。',
    },
  },
  {
    image: '04-sunflower',
    date: '2026-12-09',
    title: { 'zh-tw': '向日葵與稻草人', en: 'Sunflowers and a scarecrow', ja: 'ひまわりとかかし' },
    desc: {
      'zh-tw': '隨風搖曳的夏天。',
      en: 'A summer swaying in the wind.',
      ja: '風にゆれる夏。',
    },
  },
  {
    image: '05-smooth',
    date: '2026-12-09',
    title: {
      'zh-tw': '全島換成平滑 3D',
      en: 'The whole island goes smooth',
      ja: '島ぜんぶをなめらかな 3D に',
    },
    desc: {
      'zh-tw': '圓滑、溫暖的版本，葉山的部屋變成綠色小店。',
      en: 'Rounder and warmer. Hayama’s Room became a little green shop.',
      ja: '丸くてあたたかい版。葉山の部屋は緑の小さなお店になった。',
    },
  },
  {
    image: '06-arcade',
    date: '2026-12-09',
    title: {
      'zh-tw': '電玩館變成 Breakout Fever Forever',
      en: 'The arcade becomes Breakout Fever Forever',
      ja: 'ゲームセンターが Breakout Fever Forever に',
    },
    desc: {
      'zh-tw': '誇張的霓虹招牌和雙足機器人。',
      en: 'A flashy neon sign and a two-legged robot.',
      ja: '派手なネオン看板と二足歩行のロボット。',
    },
  },
  {
    image: '07-dock',
    date: '2026-12-10',
    title: { 'zh-tw': '碼頭搬家、海浪出現', en: 'A new dock and waves', ja: '桟橋の引っ越しと波' },
    desc: {
      'zh-tw': '向日葵圍籬、海浪，海鷗和史萊姆也上島了。',
      en: 'A sunflower fence, waves, and the seagulls and slimes moved in.',
      ja: 'ひまわりの柵と波。カモメとスライムも島にやってきた。',
    },
  },
  {
    image: '08-big',
    date: '2026-12-10',
    title: {
      'zh-tw': '島放大，家門口能騎車',
      en: 'A bigger island you can ride around',
      ja: '島が大きくなり、家の前で走れる',
    },
    desc: {
      'zh-tw': '路、路燈和樹，慢慢鋪滿整座島。',
      en: 'Roads, lamps and trees slowly cover the whole island.',
      ja: '道と街灯と木が、島じゅうに広がっていく。',
    },
  },
  {
    image: '09-runway',
    date: '2026-12-13',
    title: {
      'zh-tw': '機庫前蓋了跑道',
      en: 'A runway in front of the hangar',
      ja: '格納庫の前に滑走路',
    },
    desc: {
      'zh-tw': '拍照景點也一個個變多。',
      en: 'Photo spots started multiplying, too.',
      ja: '撮影スポットも少しずつ増えた。',
    },
  },
  {
    image: '10-plants',
    date: '2026-12-16',
    title: {
      'zh-tw': '植物換成 Quaternius 素材包',
      en: 'Plants from the Quaternius pack',
      ja: '植物を Quaternius の素材に',
    },
    desc: {
      'zh-tw': '樹木和棕櫚換新，島變得茂密。',
      en: 'New trees and palms; the island got lush.',
      ja: '木とヤシが新しくなり、島が茂った。',
    },
  },
  {
    image: '11-sea',
    date: '2026-12-16',
    title: {
      'zh-tw': '草地隨風擺，海重畫',
      en: 'Grass in the wind, a redrawn sea',
      ja: '風になびく草、描き直した海',
    },
    desc: {
      'zh-tw': '整片草地加上程式生成的海。',
      en: 'A field of swaying grass and a procedurally generated sea.',
      ja: '一面の草原と、プログラムで作った海。',
    },
  },
  {
    image: '12-skin',
    date: '2026-12-18',
    title: { 'zh-tw': '島換新皮', en: 'A new skin for the island', ja: '島の衣替え' },
    desc: {
      'zh-tw': '石板路、新向日葵、Quaternius 的草色和石頭紋。',
      en: 'Cobblestone roads, new sunflowers, and Quaternius grass and rock textures.',
      ja: '石畳の道、新しいひまわり、Quaternius の草色と岩の模様。',
    },
  },
  {
    image: '13-monsters',
    date: '2026-12-18',
    title: { 'zh-tw': '三隻新怪物上島', en: 'Three new monsters', ja: '新しいモンスター 3 匹' },
    desc: {
      'zh-tw': '大噗溜王、石頭怪、小樹精。',
      en: 'The Great Puliu King, a rock golem and a little tree sprite.',
      ja: '大プリウ王、岩のゴーレム、小さな木の精。',
    },
  },
  {
    image: '14-grassdye',
    date: '2026-12-20',
    title: {
      'zh-tw': '草的顏色亮一階',
      en: 'A brighter shade of grass',
      ja: '草の色をひと段明るく',
    },
    desc: {
      'zh-tw': '12/19 到 12/22 島的模型沒有變，只有這次的草色調整。',
      en: 'From Dec 19 to 22 the island model did not change; only the grass colour did.',
      ja: '12/19〜12/22 は島のモデルは変わらず、草の色だけを調整した。',
    },
  },
  {
    image: '15-cave',
    date: '2026-12-23',
    title: { 'zh-tw': '長滿苔草的石拱門', en: 'A mossy stone arch', ja: '苔むした石のアーチ' },
    desc: {
      'zh-tw': '寶箱怪的山洞改了樣子，崖壁換上岩面。',
      en: 'The chest monster’s cave was reshaped and the cliffs got rock faces.',
      ja: '宝箱モンスターの洞窟が変わり、崖に岩肌がついた。',
    },
  },
  {
    image: '16-crab',
    date: '2026-12-23',
    title: {
      'zh-tw': '街機小螃蟹上班',
      en: 'The arcade crab starts work',
      ja: 'アーケードのカニ、出勤',
    },
    desc: {
      'zh-tw': '晚上會倒車停到電玩館旁邊充電。',
      en: 'At night it reverses next to the arcade to recharge.',
      ja: '夜はゲームセンターの横にバックで停まって充電する。',
    },
  },
  {
    image: '17-museum',
    date: '2026-12-24',
    title: { 'zh-tw': '作品陳列館蓋好了', en: 'The museum opens', ja: '作品展示館が完成' },
    desc: {
      'zh-tw': '蓋在高台上，周圍種了樹，大門前有四面旗子。',
      en: 'Built on the plateau, ringed with trees, with four flags by the front gate.',
      ja: '高台に建ち、まわりに木を植え、正門の前に旗が 4 本。',
    },
  },
  {
    image: '18-dice',
    date: '2026-12-25',
    title: {
      'zh-tw': '骰子廣場變成噴水骰塔',
      en: 'The dice square becomes a fountain tower',
      ja: 'サイコロ広場が噴水サイコロ塔に',
    },
    desc: {
      'zh-tw': '圓形石塔、噴水池，還有浮空的 D20。',
      en: 'A round stone tower, a fountain, and a floating D20.',
      ja: '丸い石の塔と噴水、宙に浮かぶ D20。',
    },
  },
  {
    image: '19-dragon',
    date: '2026-12-26',
    title: {
      'zh-tw': '希戟羅之塔住了一隻龍',
      en: 'A dragon on Sigiroll Tower',
      ja: 'シギロールの塔にドラゴン',
    },
    desc: {
      'zh-tw': '龍窩在北邊外海的孤島上。',
      en: 'Its nest is on a lonely islet off the north coast.',
      ja: '巣は北の沖にある小さな島。',
    },
  },
  {
    image: '20-alpine',
    date: '2026-12-27',
    title: {
      'zh-tw': '島長出了一座高山',
      en: 'A tall mountain rises on the island',
      ja: '島に高い山ができた',
    },
    desc: {
      'zh-tw': '山上的瀑布流成小河，穿過全島流進海裡，兩座橋跨過河；山背面有個黑黑的山洞。',
      en: 'A waterfall on the mountain becomes a river across the island and into the sea, with two bridges over it. On the back of the mountain there is a dark cave.',
      ja: '山の滝は小川になって島を横切り、海へ。川には橋が二つ。山の裏には暗い洞くつがあります。',
    },
  },
  {
    image: '21-cliffs',
    date: '2026-12-29',
    title: {
      'zh-tw': '海邊的牆換成岩石',
      en: 'The seaside walls turn to rock',
      ja: '海辺の壁が岩に',
    },
    desc: {
      'zh-tw':
        '海邊的綠色直牆換成岩石，三棟建築腳下鋪了草皮，向日葵田變大，河裡也有魚了。廣場多了一條通往陳列館的小路。',
      en: 'The green walls by the sea are now rock, turf covers the ground around three buildings, the sunflower field is bigger, and there are fish in the river. A footpath now links the plaza and the museum.',
      ja: '海辺の緑の壁が岩になり、三つの建物の足もとに芝生が生え、ひまわり畑が広くなり、川には魚もいます。広場から展示館への小道もできました。',
    },
  },
  {
    image: '22-charm-shop',
    date: '2027-01-01',
    title: {
      'zh-tw': '碼頭開了一間吊飾小舖',
      en: 'A charm shop opens at the pier',
      ja: '桟橋にチャームのお店',
    },
    desc: {
      'zh-tw':
        '看左下角：摳摳的小舖旁邊停了兩排出租腳踏車，路的另一邊是掛秒數牌的架子。電玩館前面的小螃蟹頂著「1P」在等人投幣。',
      en: 'Look at the bottom left: two rows of rental bikes beside Koko’s shop, and the rack for ride times across the road. Outside the arcade, the crab wears a 1P sign and waits for a coin.',
      ja: '左下を見てください。ココのお店の横にレンタサイクルが 2 列、道の向かいがタイムの札を掛けるラックです。ゲームセンターの前では、カニが「1P」の札をのせてコインを待っています。',
    },
  },
];

/** 照片的網址 */
export const growthImage = (image: string) => `/works/island-growth/${image}.jpg`;

/** 第一張到最後一張相隔幾天（含頭尾） */
export const growthDays = (list: readonly Growth[]): number => {
  const day = (d: string) => Date.parse(`${d}T00:00:00Z`) / 86_400_000;
  return Math.round(day(list[list.length - 1].date) - day(list[0].date)) + 1;
};
