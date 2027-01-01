// 資料庫規則的測試：在 Firestore 模擬器上跑，不會碰到正式的資料庫。跑法見同資料夾的 README.md。
import { after, before, beforeEach, test } from 'node:test';
import { readFileSync } from 'node:fs';
import {
  assertFails as no,
  assertSucceeds as yes,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
} from 'firebase/firestore';

let env;
before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-hayama',
    firestore: {
      host: '127.0.0.1',
      port: 8181,
      rules: readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8'),
    },
  });
});
beforeEach(() => env.clearFirestore());
after(() => env.cleanup());

const as = (uid) =>
  (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore();
const at = (uid, path) => doc(as(uid), path);
const PLATE = 'islands/home/plates/me';
const RIDE = 'islands/home/rides/me';
const plate = (o = {}) => ({
  initials: 'YAM',
  time: 1234,
  charms: ['slime', 'dragon'],
  dice: 0.5,
  at: serverTimestamp(),
  ...o,
});
const ride = (o = {}) => ({
  route: 'pier:0,0;pier:120,20;seaside_g:500,40',
  outfit: 'girl.0.1.2.3.4.5.6.7.8.9.10.11.12.13.0.1',
  dice: 0.25,
  at: serverTimestamp(),
  ...o,
});
/** 不經過規則，直接放一筆很久以前的 */
const old = (path, data) =>
  env.withSecurityRulesDisabled((c) =>
    setDoc(doc(c.firestore(), path), { ...data, at: Timestamp.fromMillis(Date.now() - 60000) }),
  );

test('掛自己的牌子可以，掛別人的、沒登入都不行', async () => {
  await yes(setDoc(at('me', PLATE), plate()));
  await no(setDoc(at('you', PLATE), plate()));
  await no(setDoc(at(null, PLATE), plate()));
  await yes(setDoc(at('me', 'islands/home-test/plates/me'), plate({ charms: [] })));
});

test('格式不對的牌子掛不上去', async () => {
  const bad = [
    { initials: 'yam' },
    { initials: 'YAMA' },
    { initials: '葉山一' },
    { initials: 'SEX' },
    { time: 399 },
    { time: 36001 },
    { time: 1234.5 },
    { time: '1234' },
    { charms: ['a1', 'b1', 'c1', 'd1'] },
    { charms: ['slime', 'slime'] },
    { charms: ['<b>'] },
    { charms: 'slime' },
    { dice: 1 },
    { at: Timestamp.fromMillis(0) },
    { message: 'hi' },
  ];
  for (const o of bad) await no(setDoc(at('me', PLATE), plate(o)));
  const { dice: _, ...missing } = plate();
  await no(setDoc(at('me', PLATE), missing));
});

test('變快或換吊飾可以，變慢不行，太快又存一次不行', async () => {
  await old(PLATE, plate());
  await no(setDoc(at('me', PLATE), plate({ time: 1235 })));
  await yes(setDoc(at('me', PLATE), plate({ charms: ['crab'] })));
  await no(setDoc(at('me', PLATE), plate({ time: 1000 })));
});

test('留自己的身影可以，亂寫的不行', async () => {
  await yes(setDoc(at('me', RIDE), ride()));
  await no(setDoc(at('you', RIDE), ride()));
  await no(
    setDoc(at('me', 'islands/home-test/rides/me'), ride({ route: '<script>alert(1)</script>' })),
  );
  await no(
    setDoc(at('me', 'islands/home-test/rides/me'), ride({ route: 'pier:0,0;'.repeat(700) })),
  );
  await no(setDoc(at('me', 'islands/home-test/rides/me'), ride({ outfit: 'girl' })));
  await no(setDoc(at('me', 'islands/home-test/rides/me'), ride({ name: 'x' })));
  await yes(
    setDoc(at('me', 'islands/home-test/rides/me'), ride({ route: 'pier:0,0;'.repeat(600) })),
  );
});

test('只有本人能收回', async () => {
  for (const path of [PLATE, RIDE]) {
    await old(path, path === PLATE ? plate() : ride());
    await no(deleteDoc(at('you', path)));
    await no(deleteDoc(at(null, path)));
    await yes(deleteDoc(at('me', path)));
  }
});

test('誰都能看，但一次最多 12 筆', async () => {
  await old(PLATE, plate());
  const db = as(null);
  await yes(getDoc(doc(db, PLATE)));
  const plates = collection(db, 'islands/home/plates');
  await yes(getDocs(query(plates, orderBy('at', 'desc'), limit(12))));
  await no(getDocs(query(plates, orderBy('at', 'desc'), limit(13))));
  await no(getDocs(plates));
});

const resident = (o = {}) => ({
  initials: 'YAM',
  since: '2026-12-24',
  charms: ['slime', 'dragon', 'crab', 'rock'],
  outfit: 'girl.0.1.2.3.4.5.6.7.8.9.10.11.12.13.0.1',
  at: serverTimestamp(),
  ...o,
});
const HOUSE = 'residents/me';
const google = (uid, path) =>
  doc(
    env
      .authenticatedContext(uid, { firebase: { identities: { 'google.com': ['1'] } } })
      .firestore(),
    path,
  );

test('島民證：綁了 Google 的本人才能存、才能看、才能刪', async () => {
  await yes(getDoc(google('me', HOUSE))); // 還沒存過也問得到
  await no(setDoc(at('me', HOUSE), resident())); // 只有匿名登入
  await no(setDoc(google('you', HOUSE), resident()));
  await yes(setDoc(google('me', HOUSE), resident()));
  await yes(setDoc(google('me', 'residents-test/me'), resident({ charms: [] })));
  await yes(getDoc(google('me', HOUSE)));
  for (const who of [google('you', HOUSE), at('me', HOUSE), at(null, HOUSE)]) {
    await no(getDoc(who));
    await no(deleteDoc(who));
  }
  await no(getDocs(query(collection(google('me', HOUSE).firestore, 'residents'), limit(1))));
  await no(setDoc(google('me', HOUSE), resident())); // 太快又存一次
  await yes(deleteDoc(google('me', HOUSE)));
});

test('島民證：格式不對的存不進去', async () => {
  const bad = [
    { initials: 'SEX' },
    { since: '昨天' },
    { since: '2026-12-24T00:00' },
    { charms: 'slime' },
    { charms: ['<b>'] },
    { charms: ['slime', 1] },
    { charms: ['a.b'.repeat(9)] },
    { charms: Array(61).fill('slime') },
    { outfit: 'girl' },
    { email: 'a@b.c' },
    { at: Timestamp.fromMillis(0) },
  ];
  for (const o of bad) await no(setDoc(google('me', HOUSE), resident(o)));
  await yes(setDoc(google('me', HOUSE), resident({ charms: Array(60).fill('a'.repeat(16)) })));
});

const mailDay = (now = Date.now()) => Math.floor((now + 8 * 3600e3) / 86400e3);
const note = (o = {}) => ({
  name: '小明',
  where: 0,
  saw: 7,
  felt: 3,
  at: serverTimestamp(),
  ...o,
});
const letter = (uid, day = mailDay(), place = 'home') => `islands/${place}/letters/${uid}_${day}`;

test('信箱：一人一天寄一封，寄出去就不能讀、改、收回', async () => {
  const mine = at('me', letter('me'));
  await yes(setDoc(mine, note()));
  await no(setDoc(mine, note({ felt: 1 })));
  await no(getDoc(mine));
  await no(deleteDoc(mine));
  await yes(setDoc(at('me', letter('me', mailDay(), 'home-test')), note()));
  await no(setDoc(at('you', letter('me', mailDay(), 'home-test')), note()));
  await no(setDoc(at(null, letter('you')), note()));
  await no(setDoc(at('you', letter('you', mailDay() - 1)), note()));
  await no(setDoc(at('you', letter('you', mailDay() + 1)), note()));
  await no(setDoc(at('you', 'islands/home/letters/hi'), note()));
  await no(setDoc(at('you', letter('you', mailDay(), 'mars')), note()));
});

test('信箱：格式不對的寄不出去', async () => {
  const bad = [
    { name: '' },
    { name: '   ' },
    { name: '一'.repeat(13) },
    { name: '<b>hi</b>' },
    { name: 'a\nb' },
    { name: 7 },
    { where: -1 },
    { saw: 32 },
    { felt: 1.5 },
    { felt: '1' },
    { message: 'hi' },
    { at: Timestamp.fromMillis(0) },
  ];
  for (const o of bad) await no(setDoc(at('me', letter('me')), note(o)));
  const { saw: _, ...missing } = note();
  await no(setDoc(at('me', letter('me')), missing));
  await yes(setDoc(at('me', letter('me')), note({ name: '一二三四五六七八九十🐸🐸' })));
});

test('信箱：只有島主能看、能丟，一次最多 12 封', async () => {
  await old('judges/boss', {});
  await old(letter('me'), note());
  const list = (uid, n) =>
    getDocs(query(collection(as(uid), 'islands/home/letters'), orderBy('at', 'desc'), limit(n)));
  await yes(list('boss', 12));
  await no(list('boss', 13));
  await no(list('you', 12));
  await no(list(null, 1));
  await no(setDoc(at('boss', letter('me')), note()));
  await no(deleteDoc(at('you', letter('me'))));
  await yes(deleteDoc(at('boss', letter('me'))));
});

// ---------------------------------------------------------------- 刪資料的申請

const ask = (o = {}) => ({
  kind: 'plate',
  initials: 'YAM',
  note: '換手機了\n45.3 秒那塊',
  contact: '',
  at: serverTimestamp(),
  ...o,
});
const slip = (uid, day = mailDay(), box = 'requests') => `${box}/${uid}_${day}`;

test('刪除申請：一人一天送一份，送出去就不能讀、改、收回', async () => {
  const mine = at('me', slip('me'));
  await yes(setDoc(mine, ask()));
  await no(setDoc(mine, ask({ note: 'x' })));
  await no(getDoc(mine));
  await no(deleteDoc(mine));
  await yes(setDoc(at('me', slip('me', mailDay(), 'requests-test')), ask({ initials: '' })));
  await no(setDoc(at('you', slip('me', mailDay(), 'requests-test')), ask()));
  await no(setDoc(at(null, slip('you')), ask()));
  await no(setDoc(at('you', slip('you', mailDay() + 1)), ask()));
  await no(setDoc(at('you', slip('you', mailDay(), 'requests-x')), ask()));
});

test('刪除申請：格式不對的送不出去', async () => {
  const bad = [
    { kind: '' },
    { kind: 7 },
    { initials: 'ab' },
    { note: '一'.repeat(301) },
    { contact: 'a'.repeat(101) },
    { extra: 1 },
    { at: Timestamp.fromMillis(0) },
  ];
  for (const o of bad) await no(setDoc(at('me', slip('me')), ask(o)));
  const { contact: _, ...missing } = ask();
  await no(setDoc(at('me', slip('me')), missing));
});

test('刪除申請：只有島主能看、能丟，也能幫忙刪牌子和身影', async () => {
  await old('judges/boss', {});
  await old(slip('me'), ask());
  await old('islands/home/plates/me', plate());
  await old('islands/home/rides/me', { x: 1 });
  const list = (uid, n) =>
    getDocs(query(collection(as(uid), 'requests'), orderBy('at', 'desc'), limit(n)));
  await yes(list('boss', 12));
  await no(list('boss', 13));
  await no(list('you', 12));
  await no(list(null, 1));
  await no(deleteDoc(at('you', slip('me'))));
  await yes(deleteDoc(at('boss', slip('me'))));
  await no(deleteDoc(at('you', 'islands/home/plates/me')));
  await yes(deleteDoc(at('boss', 'islands/home/plates/me')));
  await yes(deleteDoc(at('boss', 'islands/home/rides/me')));
  await no(setDoc(at('boss', 'islands/home/plates/me'), plate()));
});

test('其他地方全部鎖住', async () => {
  await no(setDoc(at('me', 'islands/mars/plates/me'), plate()));
  await no(setDoc(at('me', 'islands/home'), { x: 1 }));
  await no(getDoc(at('me', 'islands/home')));
  await no(setDoc(at('me', 'anything/me'), { x: 1 }));
  await no(getDoc(at('me', 'anything/me')));
});

test('不能自己當島主', async () => {
  await no(setDoc(at('me', 'judges/me'), { ok: true }));
  await no(getDoc(at('me', 'judges/me')));
});
