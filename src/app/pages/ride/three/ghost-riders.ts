import {
  type Camera,
  type Color,
  Frustum,
  MathUtils,
  Matrix4,
  Mesh,
  type Object3D,
  Sphere,
  Vector3,
} from 'three';
import { decodeRoute, routeAt, type RoutePoint } from '../../../core/site/route';
import type { Outfit } from '../../../core/site/outfit';
import { Look } from '../../../shared/three/look';
import { Bike } from './bike';
import type { Place, RoadNet } from './road';
import { Veil } from './veil';

/**
 * 騎過的身影：別的訪客騎過的路線和穿搭，半透明的騎士照著再騎一次，騎完淡掉、從頭再來。
 * 靠近時舉手揮一揮。半透明怎麼畫才不會看到裡面，見 veil.ts。不投影、不擋路，也不會被當成照片的主角。
 */
export interface GhostTrip {
  route: string;
  outfit: Outfit;
}

const OPACITY = 0.74;
/** 出現、消失各幾秒；騎完隔幾秒再出發 */
const FADE = 2.5;
const PAUSE = 6;
/** 多近開始揮手、鏡頭多近就讓開（不然整個畫面都是半透明的人） */
const HELLO = 12;
const TOO_CLOSE = 3;
/** 騎在路的旁邊一點，才不會跟玩家疊在一起（公尺） */
const SIDE = 0.8;
/** 多遠開始淡掉、多遠就不畫（反正看不清楚） */
const FAR = [70, 90] as const;
/** 整個人加車的範圍（公尺）：沒進畫面就不畫，一個人有五十幾個零件 */
const ROOM = 2.5;

class GhostRider {
  readonly root: Object3D;
  private readonly veil: Veil;
  private readonly length: number;
  private t: number;
  private last: Vector3 | null = null;
  private yaw = 0;
  private hello = 0;
  private opacity = -1;
  private readonly around = new Sphere(new Vector3(), ROOM);

  constructor(
    readonly bike: Bike,
    private readonly points: readonly RoutePoint[],
    private readonly edges: ReadonlyMap<string, Place['edge']>,
    start: number,
  ) {
    this.root = bike.root;
    this.root.name = 'ghost';
    this.length = points.at(-1)!.t;
    this.t = this.length * start;
    this.veil = new Veil(this.root);
    this.fade(0);
    this.root.visible = false;
  }

  update(dt: number, clock: number, rider: Vector3, camera: Camera, view: Frustum): void {
    this.t += dt;
    if (this.t > this.length + PAUSE) {
      this.t = 0;
      this.last = null;
    }
    const at = routeAt(this.points, Math.min(this.t, this.length));
    const edge = this.edges.get(at.edge)!;
    const s = at.k * edge.length;
    const [x, y, z] = edge.at(s);
    const heading = edge.heading(s) + (at.dir > 0 ? 0 : Math.PI);
    const turn = Math.atan2(Math.sin(heading - this.yaw), Math.cos(heading - this.yaw));
    this.yaw = this.last ? this.yaw + turn * (1 - Math.exp(-dt * 8)) : heading;
    // 靠右騎：車身的 -x 是右手邊
    const pos = new Vector3(x - Math.cos(this.yaw) * SIDE, y + 0.1, z + Math.sin(this.yaw) * SIDE);
    const moved = this.last ? Math.min(pos.distanceTo(this.last), 2) : 0;
    this.last = pos;
    this.root.position.copy(pos);
    this.root.rotation.set(-Math.atan(edge.slope(s) * at.dir), this.yaw, 0, 'YXZ');

    const near = pos.distanceTo(rider);
    const eye = pos.distanceTo(camera.position);
    const ends = Math.min(this.t / FADE, (this.length - this.t) / FADE);
    this.fade(
      OPACITY *
        MathUtils.clamp(ends, 0, 1) *
        MathUtils.smoothstep(eye, TOO_CLOSE - 1, TOO_CLOSE + 1) *
        (1 - MathUtils.smoothstep(eye, ...FAR)),
    );
    this.around.center.copy(pos).y += 1;
    this.root.visible = this.opacity > 0.01 && view.intersectsSphere(this.around);
    if (!this.root.visible) return;
    this.bike.setStand(MathUtils.clamp(1 - moved / Math.max(dt, 1e-3), 0, 1));
    this.bike.roll(moved, true);
    this.bike.tick(dt);
    this.hello += ((near < HELLO ? 1 : 0) - this.hello) * (1 - Math.exp(-dt * 5));
    if (this.hello > 0.02) this.bike.wave(this.hello, clock);
  }

  setTint(tint: Color): void {
    this.bike.setTint(tint);
    this.veil.setTint(tint);
  }

  private fade(opacity: number): void {
    if (Math.abs(opacity - this.opacity) < 0.005) return;
    this.opacity = opacity;
    this.veil.setOpacity(opacity);
  }
}

export class GhostRiders {
  /** 鏡頭看得到的範圍 */
  private readonly view = new Frustum();
  private readonly lens = new Matrix4();

  private constructor(private readonly riders: GhostRider[]) {}

  get objects(): Object3D[] {
    return this.riders.map((r) => r.root);
  }

  /** 路線對不上這座島的（路改掉了、格式怪怪的）就不出現；都沒有是 null */
  static async load(
    trips: readonly GhostTrip[],
    net: RoadNet,
    tint: Color,
  ): Promise<GhostRiders | null> {
    const edges = new Map(net.edges.map((e) => [e.data.id, e]));
    const riders = await Promise.all(
      trips.map(async ({ route, outfit }, i) => {
        const points = decodeRoute(route, (id) => edges.has(id));
        if (!points) return null;
        // 每個身影用自己的一份材質，調透明度才不會動到玩家的車
        const bike = await Bike.load(new Look(), outfit);
        bike.setTint(tint);
        // 從路線的不同地方開始，才不會全部擠在碼頭
        return new GhostRider(bike, points, edges, (i + 0.5) / trips.length);
      }),
    );
    const ok = riders.filter((r) => r !== null);
    return ok.length ? new GhostRiders(ok) : null;
  }

  /** 不要了：還掉模型和材質（每個身影都是自己的一份） */
  dispose(): void {
    for (const { root } of this.riders)
      root.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        o.geometry.dispose();
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose();
      });
  }

  setTint(tint: Color): void {
    for (const r of this.riders) r.setTint(tint);
  }

  update(dt: number, clock: number, rider: Vector3, camera: Camera): void {
    const { projectionMatrix, matrixWorldInverse } = camera;
    this.view.setFromProjectionMatrix(
      this.lens.multiplyMatrices(projectionMatrix, matrixWorldInverse),
    );
    for (const r of this.riders) r.update(dt, clock, rider, camera, this.view);
  }
}
