import { type Object3D, Quaternion, Vector3 } from 'three';

/** 騎到這麼快（公尺／秒）披風就飄到最高 */
const FULL = 13;
/** 一格之間移動得比這還快（公尺／秒），是被搬走（回到起點、上下車），不是騎過去的 */
const JUMP = 25;
/** 揚起來、垂下去各要多快跟上（1/秒）：布比較慢才落下 */
const RISE = 3;
const FALL = 1.8;
/** 波浪一秒跑幾弧度：剛飄起來時、飄到最高時 */
const BEAT = [4, 13] as const;

/** 披風要變形成什麼樣子：fly 是揚多高（0～1），waveA、waveB 是波浪的兩半（見 tools/ride-kit/extra/clothes.py 的 flying） */
export interface Flap {
  readonly fly: number;
  readonly waveA: number;
  readonly waveB: number;
}

const HANGING: Flap = { fly: 0, waveA: 0, waveB: 0 };

/** 披風飄多高：看人往前移動多快。騎車、走路、坐小螃蟹都用同一套，不用別人告訴它速度 */
export class Flutter {
  private last: Vector3 | null = null;
  private fly = 0;
  private beat = 0;
  private readonly at = new Vector3();
  private readonly ahead = new Vector3();
  private readonly turn = new Quaternion();

  update(body: Object3D, dt: number): Flap {
    if (dt <= 0) return this.flap();
    body.getWorldPosition(this.at);
    this.ahead.set(0, 0, 1).applyQuaternion(body.getWorldQuaternion(this.turn));
    const speed = this.last ? this.last.sub(this.at).negate().dot(this.ahead) / dt : 0;
    this.last = (this.last ?? new Vector3()).copy(this.at);
    if (Math.abs(speed) > JUMP) return this.flap();
    const goal = Math.min(Math.max(speed / FULL, 0), 1) ** 0.8;
    this.fly += (goal - this.fly) * (1 - Math.exp(-dt * (goal > this.fly ? RISE : FALL)));
    if (goal === 0 && this.fly < 1e-3) this.fly = 0;
    this.beat = (this.beat + dt * (BEAT[0] + (BEAT[1] - BEAT[0]) * this.fly)) % (Math.PI * 2);
    return this.flap();
  }

  /** 垂著不動 */
  rest(): Flap {
    this.last = null;
    this.fly = 0;
    return HANGING;
  }

  private flap(): Flap {
    const size = Math.min(1, this.fly * 1.6);
    return {
      fly: this.fly,
      waveA: size * Math.cos(this.beat),
      waveB: size * Math.sin(this.beat),
    };
  }
}
