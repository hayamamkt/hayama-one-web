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

const as = (uid) => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore();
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
  await no(setDoc(at('me', 'islands/home-test/rides/me'), ride({ route: '<script>alert(1)</script>' })));
  await no(setDoc(at('me', 'islands/home-test/rides/me'), ride({ route: 'pier:0,0;'.repeat(700) })));
  await no(setDoc(at('me', 'islands/home-test/rides/me'), ride({ outfit: 'girl' })));
  await no(setDoc(at('me', 'islands/home-test/rides/me'), ride({ name: 'x' })));
  await yes(setDoc(at('me', 'islands/home-test/rides/me'), ride({ route: 'pier:0,0;'.repeat(600) })));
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

test('其他地方全部鎖住', async () => {
  await no(setDoc(at('me', 'islands/mars/plates/me'), plate()));
  await no(setDoc(at('me', 'islands/home'), { x: 1 }));
  await no(getDoc(at('me', 'islands/home')));
  await no(setDoc(at('me', 'anything/me'), { x: 1 }));
  await no(getDoc(at('me', 'anything/me')));
});
