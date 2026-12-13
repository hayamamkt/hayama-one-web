import { Group, Object3D } from 'three';
import { findThings } from './ride-scene';

function node(name: string, ...children: Object3D[]): Object3D {
  const o = new Group();
  o.name = name;
  o.add(...children);
  return o;
}

describe('findThings', () => {
  it('表上的東西照名字認：碼頭、小帆船、向日葵（花朵算同一朵）', () => {
    const head = node('sunflower_3_head');
    const root = node(
      'root',
      node('dock'),
      node('bld_boat'),
      node('sunflower_3', head),
      node('tree'),
    );
    const found = findThings(root);
    expect(found.map((f) => f.id)).toEqual(['dock', 'boat', 'sunflower']);
    expect(found[2].parts).toContain(head);
  });

  it('取名 thing_<名字> 的東西自動認出來；同一種好幾個加編號', () => {
    const root = node(
      'root',
      node('thing_mailbox'),
      node('thing_mailbox_2'),
      node('thing_red_mailbox'),
    );
    expect(findThings(root).map((f) => f.id)).toEqual(['mailbox', 'mailbox', 'red_mailbox']);
  });

  it('認出來的東西裡面不再找（好幾種材質時，裡面的網格叫 <名字>_1）', () => {
    const root = node(
      'root',
      node('thing_mailbox', node('thing_mailbox_1'), node('thing_mailbox_2')),
    );
    expect(findThings(root).length).toBe(1);
  });
});
