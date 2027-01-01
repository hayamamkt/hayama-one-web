import {
  Color,
  type Material,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  PointLight,
  Vector3,
} from 'three';

/**
 * 寶箱怪山洞的光：平常洞裡什麼都是暗的（岩壁、金幣、水晶、寶箱）；
 * 按快門把寶箱怪叫醒的那一刻，水晶一起發光，整個洞亮起來，等牠退回去才慢慢暗掉。
 *
 * 暗是在著色器裡照「離洞口多深」壓下去的，洞口外面的岩石和藤蔓完全不受影響。
 * 首頁的島也用它：沒有人在那裡按快門，不呼叫 update，洞裡就一直是暗的。
 * 水晶靠自己發光，真的燈只有一盞，一直都在、平常亮度 0：燈的數量不變，著色器就不用重編。
 */
/** 洞口的位置（地面正中央）和朝外的方向 */
export interface CaveMouth {
  at: [number, number, number];
  facing: [number, number];
}

/** 從洞口往裡面（公尺）：這裡開始變暗、到這裡全暗 */
const DIM_FROM = 0.2;
const DIM_FULL = 1.6;
/** 洞口的地板提早變暗（公尺）：從空中往下看，才不會看到門口那一地金幣 */
const FLOOR_EARLY = 1.9;
/** 全暗的時候還剩幾成亮：留一點點輪廓 */
const DARK = 0.03;
/** 亮起來、暗下去要幾秒 */
const RISE = 0.12;
const FALL = 0.9;
/** 水晶的材質（名字帶著顏色）、發光時多亮 */
const CRYSTAL = /^neon_([0-9a-f]{6})$/i;
const CRYSTAL_GLOW = 0.8;
/** 水晶照出來的光：顏色、多亮、照多遠、在洞裡多深、多高 */
const LIGHT = { color: '#7ff0dc', power: 34, reach: 9, deep: 3.6, up: 2.6 };
/**
 * 亮起來時補的光，out 是照到洞口外多遠：岩壁映著水晶的顏色，只在洞裡；
 * 寶箱怪撲到洞口，臉背著水晶，補一點白光才看得清楚
 */
interface Fill {
  color: Color;
  out: number;
}
const ROCK_FILL: Fill = { color: new Color('#5fd8c4').multiplyScalar(0.6), out: 0 };
const FACE_FILL: Fill = { color: new Color('#fff4e6').multiplyScalar(0.55), out: 3 };

/** 島模型裡屬於山洞的物件 */
const PARTS = ['thing_mimic_cave', 'rock_cave_sill'];

export class CaveMood {
  /** 亮幾成 */
  private readonly lit = { value: 0 };
  private readonly mouth: { value: Vector3 };
  private readonly facing: { value: Vector3 };
  private readonly crystals: MeshStandardMaterial[] = [];
  readonly light = new PointLight(LIGHT.color, 0, LIGHT.reach, 2);

  constructor(mouth: CaveMouth, island: Object3D) {
    this.mouth = { value: new Vector3(...mouth.at) };
    this.facing = { value: new Vector3(mouth.facing[0], 0, mouth.facing[1]) };
    this.light.position.copy(this.mouth.value).addScaledVector(this.facing.value, -LIGHT.deep);
    this.light.position.y += LIGHT.up;
    for (const name of PARTS) {
      const part = island.getObjectByName(name);
      if (part) this.dress(part, ROCK_FILL);
    }
  }

  /** 寶箱怪住進來 */
  adopt(mimic: Object3D): void {
    this.dress(mimic, FACE_FILL);
  }

  /** 在洞裡的部分平常是暗的，亮的時候補上 fill。材質換成自己的一份，別處同名的不受影響 */
  private dress(root: Object3D, fill: Fill): void {
    const done = new Map<Material, Material>();
    root.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const src = o.material as Material;
      let m = done.get(src);
      if (!m)
        done.set(
          src,
          (m = this.dim(CRYSTAL.test(src.name) ? this.crystal(src) : src.clone(), fill)),
        );
      o.material = m;
    });
  }

  update(dt: number, awake: boolean): void {
    const { lit } = this;
    lit.value = MathUtils.clamp(lit.value + (awake ? dt / RISE : -dt / FALL), 0, 1);
    this.light.intensity = LIGHT.power * lit.value;
    for (const m of this.crystals) m.emissiveIntensity = CRYSTAL_GLOW * lit.value;
  }

  /** 水晶：自己發光，顏色寫在材質的名字裡 */
  private crystal(src: Material): MeshStandardMaterial {
    const { name, color, roughness, vertexColors } = src as MeshStandardMaterial;
    const m = new MeshStandardMaterial({ color, roughness, vertexColors });
    m.name = name;
    m.emissive = new Color(`#${CRYSTAL.exec(name)![1]}`);
    m.emissiveIntensity = 0;
    this.crystals.push(m);
    return m;
  }

  private dim(m: Material, fill: Fill): Material {
    m.onBeforeCompile = (shader) => {
      shader.uniforms['uCaveLit'] = this.lit;
      shader.uniforms['uCaveFill'] = { value: fill.color };
      shader.uniforms['uCaveFillOut'] = { value: fill.out };
      shader.uniforms['uCaveMouth'] = this.mouth;
      shader.uniforms['uCaveFacing'] = this.facing;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vCavePos;')
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nvCavePos = (modelMatrix * vec4(transformed, 1.0)).xyz;',
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vCavePos;
          uniform float uCaveLit;
          uniform vec3 uCaveFill;
          uniform float uCaveFillOut;
          uniform vec3 uCaveMouth;
          uniform vec3 uCaveFacing;`,
        )
        .replace(
          '#include <opaque_fragment>',
          `float caveDeep = -dot(vCavePos - uCaveMouth, uCaveFacing);
          vec3 caveAt = vCavePos - uCaveMouth;
          float caveSide = abs(dot(caveAt.xz, vec2(-uCaveFacing.z, uCaveFacing.x)));
          float caveFloor = (1.0 - smoothstep(0.12, 0.35, caveAt.y)) * (1.0 - smoothstep(1.5, 2.1, caveSide));
          float caveDim = smoothstep(${DIM_FROM.toFixed(2)}, ${DIM_FULL.toFixed(2)}, caveDeep + ${FLOOR_EARLY.toFixed(2)} * caveFloor);
          float caveNear = smoothstep(0.2, 1.6, caveDeep + uCaveFillOut);
          outgoingLight *= mix(1.0, mix(${DARK.toFixed(2)}, 1.0, uCaveLit), caveDim);
          outgoingLight += diffuseColor.rgb * uCaveFill * uCaveLit * caveNear;
          #include <opaque_fragment>`,
        );
    };
    m.customProgramCacheKey = () => 'cave';
    return m;
  }
}
