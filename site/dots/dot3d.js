/* 완전한 3D 도트 재생기 — .dot 파일(dots.py 가 구움)을 읽어 장면마다 도트를 만들고 그린다.
   페이지에 script 태그(src="dot3d.js")로 넣으면 DOT 이 생긴다. 다른 준비물은 없다.

   const hero = await DOT.load('Raynor.dot');            // 영웅 하나 (DOT.open(바이트) 도 된다)
   hero.mini    [{ko:'이동', c:동작 번호, loop, up, mount}]     미니게임 칸
   hero.skill   [{names:[['Q','관통 사격']], when, hit, step}]  스킬 (하위 동작을 게임 차례대로)
   hero.clip    [{n:'Walk A', ko:'걷기', k:'걷기', loop, ms}]   모든 동작
   hero.frameAt(c, t, loop)   동작 c 를 시작한 지 t ms 뒤에 보일 장면 번호
   hero.grid(c, f)            그 장면의 칸 {lo, n, v}: v[(x*n[1]+y)*n[2]+z] = 0 빈칸 · 1~30 색
   hero.faces(c, f)           그 장면의 겉면 = 같은 색끼리 합친 네모 (그래픽카드에 보낼 꼴, 한 번 만들면 적어 둔다)
   hero.mesh(c, f)            그 장면을 어느 엔진에나 넣는 삼각형 {pos, dir, col, ind} (three.js·Babylon·Unity·Godot …)
   DOT.quads({lo,n,v})        아무 칸 묶음이나 겉면 네모로 (건물·소품처럼 손으로 만든 것도) · DOT.mesh(네모들, pal) 그 삼각형
   hero.line(skill)           스킬 하나의 시간줄 {list:[{c, f, e 끝나는 때, s 단계}], total}
   hero.type    '인간형' '아인형' '천사형' '괴물형' '동물형' '기계형'
   hero.limb    부위마다 이름: '머리' '몸통' '윗팔 R' … '무기' '방패' '등짐' '날개' '망토' '옷'
   hero.glow    스스로 빛나는 색 번호들(pal 의 0부터, 없으면 안 적힘) — 면 방향 밝기 없이 고르게 그린다 (집정관의 빛 덩어리 몸)
   hero.fx      몸에 붙어 늘 도는 이펙트(태사다르 집정관만: 몸 입자·빛 구체, 이펙트시험/집정관/site_fx.py) — draw 의 유닛에 t(ms)를 주면 몸 다음에 그린다.
                {s 배율(발밑 기준), fps, lo, n, pal, cells 장면마다 칸 수, sph {c, r, rgb, rim}} · hero.fxAt(t) 그때의 장면 번호(fx 가 없으면 -1)

   hero.pair    늘 함께 다니는 유닛 {id:'RexxarMisha', ko:'미샤', at:[옆에 설 자리], stand:'서 있는 동작', play:{'공격':'Attack', …}} (렉사르만)

   const tools = await DOT.gears('장비.dot');            // 모든 영웅의 무기·방패 [{ko:'무라딘', kind:'무기', hand:'R', …}]
   const knight = hero.wear({off:['망토'], R:tools[12], shield:tools[3]});
        장비를 바꿔 낀 영웅 — hero 와 똑같이 쓴다(원래 hero 는 그대로다). off 벗길 갈래들 · R L 그 손의 무기(null = 빈손) · shield 방패

   const p = new DOT.Painter(canvas);
   p.view({x,y,w,h, az,el, px, at:[x,y,z]});             // 화면 네모 · 보는 각도 · 한 칸의 화소 · 가운데 볼 칸
   p.draw([{hero, c, f, at:[x,y,z], yaw, mount:{hero,c,f}}], {ink:'own', rim:1.8, inner:.45});

   좌표는 칸: x 오른쪽 · y 뒤 · z 위, 바닥 z=0, 영웅은 -y(앞)를 본다. 게임 속 길이 2.6 이 32칸(보통 영웅의 키). */
const DOT = (() => {
  const SUB = [], T3 = [-1 / 3, 0, 1 / 3];
  for (const x of T3) for (const y of T3) for (const z of T3) SUB.push([x, y, z]);
  const FILL = 10, GAP = 2, VOTE = 2, APART = 3, TINY = 1e-6, INNER = 31;   // dots.py 와 같아야 한다
  const FINE = 4, NEED = .3, CORE = .12, LIGHT = .35;                        // 천 띠: cloth.py 와 같아야 한다

  const SIDE = .5, NOD = .5, ROLL = .25, HAIR = 16, DEEP_LOOK = -3, AHEAD = [], HIDE = /^(윗팔|아래팔|무기|방패)/;
  for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x > 0 || !x && (y > 0 || !y && z > 0)) AHEAD.push([x, y, z]);

  const SIDES = [0, 4, 3, 1, 2, 5];                       // 겉면을 적는 차례: 기본 각도에서 보이는 셋(오른쪽·위·앞)이 앞에 이어진다
  const near = x => Math.floor(x + .5 + TINY), slip = x => Math.sign(x) * Math.floor(Math.abs(x) + .5 - TINY);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], axis = e => [0, 1, 2].map(i => +(i == e));
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const lean = (x, d, t) => { const v = cross(d, t), a = cross(v, x), b = cross(v, a), k = 1 + dot(d, t); return x.map((q, e) => q + a[e] + b[e] / k); };
  const QUARTER = [[1, 0, 0, 1], [0, -1, 1, 0], [-1, 0, 0, -1], [0, 1, -1, 0]];
  // 쿼터니언 → 부위의 점 p(가운데에서)를 장면의 점 M p 로 옮기는 M
  const unquat = t => {
    const L = Math.sqrt(t[0] * t[0] + t[1] * t[1] + t[2] * t[2] + t[3] * t[3]), x = t[0] / L, y = t[1] / L, z = t[2] / L, w = t[3] / L;
    return [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
      [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]];
  };

  /* 얼굴 조각을 놓는 법 (dots.py 의 Slide): 가장 가까운 반듯한 쪽을 보게 놓고, 남은 각도는 줄을 통째로 정수 칸만큼 밀어 나타낸다.
     칸 하나가 꼭 칸 하나로 가서, 앞에서 본 얼굴은 어느 장면에서나 처음 찍은 도트 그대로다. t 각도 · way [위아래 축, 가로 축, 앞뒤 축, 얼굴 쪽] · n 크기 */
  class Slide {
    constructor(t, [l, u, f, face], n) {
      const Q = unquat(t), d = Q.map(m => m[l]), far = d.map(Math.abs), top = Math.max(...far), W = far.findIndex(x => x > top - TINY);
      const A = (W + 1) % 3, B = (W + 2) % 3, s = d[W] > 0 ? 1 : -1, x = lean(Q.map(m => m[u]), d, axis(W).map(e => e * s));
      let a = Math.atan2(x[B], x[A]), j = Math.floor(a / (Math.PI / 2) + .5 + TINY);
      a -= j * Math.PI / 2; j = (j % 4 + 4) % 4;
      const g = s * ((u + 1) % 3 == f ? 1 : -1), p = QUARTER[j], cut = (x, most) => Math.min(Math.max(near(x * 4) / 4, -most), most), odd = j % 2;
      const lean2 = [cut(d[A] / d[W], odd ? NOD : ROLL), cut(d[B] / d[W], odd ? ROLL : NOD)], twist = cut(Math.tan(a), SIDE);
      this.s = t[4] / 4; this.n = n; this.m = n.map(x => Math.max(1, near(x * this.s)));
      this.off = [0, 0, 0]; this.front = [0, 0, 0]; this.M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
      for (const [w, i] of [[W, l], [A, odd ? f : u], [B, odd ? u : f]]) this.off[w] = this.m[i] % 2 / 2;
      const M = this.M;
      M[A][u] = p[0] + p[1] * twist; M[B][u] = p[2] + p[3] * twist; M[A][f] = p[1] * g; M[B][f] = p[3] * g;
      M[W][l] = s; M[A][l] = s * lean2[0]; M[B][l] = s * lean2[1];
      this.front[A] = p[1] * g * face; this.front[B] = p[3] * g * face;      // 얼굴이 보는 쪽 (축 하나)
      Object.assign(this, { l, u, f, W, A, B, g, p, lean: lean2, twist, up: s });
    }
    fit(c, e) { return this.m[e] == this.n[e] ? c : Math.floor((c + .5) * this.m[e] / this.n[e] + TINY); }
    put(c) {                                              // 늘이거나 줄인 부위의 칸 → 장면의 칸 (그림의 가운데 칸에서)
      const { m, l, u, f, g, p, off, A, B, W, up } = this, q = [0, 0, 0];
      const x = c[u] - (m[u] - 1) / 2, w = up * (c[l] - (m[l] - 1) / 2), y = g * (c[f] - (m[f] - 1) / 2) + slip(this.twist * x);
      q[A] = p[0] * x + p[1] * y + slip(this.lean[0] * w); q[B] = p[2] * x + p[3] * y + slip(this.lean[1] * w); q[W] = w;
      return q.map((a, e) => Math.round(a - .5 + off[e]));
    }
    move(c) { return this.put(c.map((a, e) => this.fit(a, e))); }
  }

  class Hero {
    constructor(raw) {
      const len = new DataView(raw.buffer, raw.byteOffset).getUint32(0, true);
      Object.assign(this, JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + len))));
      if (this.fx) { const F = this.fx, t = raw.subarray(raw.length - F.bytes); let q = 0; F.fr = F.cells.map(n => t.subarray(q, q += n * 4)); }   // 이펙트 칸은 파일 맨 끝
      let p = 4 + len;
      const take = n => raw.subarray(p, p += n);
      const wide = n => {                                 // 아래 바이트들, 위 바이트들 → int16
        const a = take(n), b = take(n), o = new Int16Array(n);
        for (let i = 0; i < n; i++) o[i] = a[i] | b[i] << 8;
        return o;
      };
      const K = this.K = this.part.length, tot = this.clip.reduce((a, c) => a + c.ms.length, 0);
      this.vox = this.part.map(n => take(n[0] * n[1] * n[2]));
      this.joints = wide(this.joint * 11);
      this.turns = this.turn.map(n => { const b = take(n * 5); return new Int8Array(b.buffer, b.byteOffset, n * 5); });
      const code = wide(tot * K), step = wide(tot * K * 3), root = wide(tot * 3);
      let a = 0, b = 0, d = 0;
      for (const c of this.clip) {
        const F = c.ms.length, pic = c.pic = new Int16Array(F * K), at = c.at = new Int32Array(F * K * 3);
        for (let k = 0; k < K; k++) for (let f = 0, v = -1; f < F; f++) {
          const x = code[a++];
          if (x) v = x - 2;
          pic[f * K + k] = v;                             // -1 = 안 보임
        }
        for (let i = 0; i < 3; i++) for (let k = 0; k < K; k++) for (let f = 0, v = 0; f < F; f++)
          at[(f * K + k) * 3 + i] = v += step[b++];
        const go = this.cloth && (c.root = new Int16Array(F * 3));
        for (let i = 0; i < 3; i++) for (let f = 0, v = 0; f < F; f++) {
          v += root[d++];
          if (go) go[f * 3 + i] = v;
          for (let k = 0; k < K; k++) at[(f * K + k) * 3 + i] += v;
        }
        let t = 0;
        c.end = c.ms.map(m => t += m);
        c.total = t;
      }
      if (this.cloth) {                                   // 천 띠의 매듭: 몸의 칸에서 떨어진 자리 (1/4 칸)
        const N = this.cloth.reduce((a, h) => a + h.n * 6, 0), band = wide(tot * N);
        let e = 0;
        for (const c of this.clip) {
          const F = c.ms.length;
          c.band = new Int16Array(F * N);
          for (let i = 0; i < N; i++) for (let f = 0, v = 0; f < F; f++) c.band[f * N + i] = v += band[e++];
        }
      }
      this.solid = []; this.rods = [];
      this.pics = this.turns.map(() => []);
      this.seen = new Map();
    }

    find(name) { return this.clip.findIndex(c => c.n == name); }

    fxAt(t) { const F = this.fx; if (!F) return -1; const n = F.fr.length; return (Math.floor(t * F.fps / 1000) % n + n) % n; }

    frameAt(c, t, loop = this.clip[c].loop) {
      const o = this.clip[c];
      if (loop) t %= o.total;
      const f = o.end.findIndex(e => t < e);
      return f < 0 ? o.end.length - 1 : f;
    }

    // 한 칸 굵기의 줄: 2x2 네모에 하나도 안 드는 칸 [x,y,z,…]
    rod(k) {
      if (this.rods[k]) return this.rods[k];
      const v = this.vox[k], [X, Y, Z] = this.part[k], out = [], on = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < X && y < Y && z < Z && v[(x * Y + y) * Z + z] > 0;
      for (let x = 0; x < X; x++) for (let y = 0; y < Y; y++) for (let z = 0; z < Z; z++) {
        if (!on(x, y, z)) continue;
        let flat = false;
        for (const a of [-1, 1]) for (const b of [-1, 1]) flat ||= on(x + a, y, z) && on(x, y + b, z) && on(x + a, y + b, z) ||
          on(x + a, y, z) && on(x, y, z + b) && on(x + a, y, z + b) || on(x, y + a, z) && on(x, y, z + b) && on(x, y + a, z + b);
        if (!flat) out.push(x, y, z);
      }
      return this.rods[k] = out;
    }

    // 속 칸(INNER)을 가장 가까운 겉칸의 색으로 바꾼 부위 (돌려 찍는 부위는 가는 줄을 빼고)
    near(k) {
      if (this.solid[k]) return this.solid[k];
      const v = this.vox[k], [X, Y, Z] = this.part[k], u = v.slice(), shell = [];
      for (let x = 0, i = 0; x < X; x++) for (let y = 0; y < Y; y++) for (let z = 0; z < Z; z++, i++)
        if (v[i] && v[i] < INNER) shell.push([x, y, z, v[i]]);
      for (let x = 0, i = 0; x < X; x++) for (let y = 0; y < Y; y++) for (let z = 0; z < Z; z++, i++) {
        if (v[i] != INNER) continue;
        let best = 1e9;
        for (const s of shell) {
          const e = (s[0] - x) ** 2 + (s[1] - y) ** 2 + (s[2] - z) ** 2;
          if (e < best) { best = e; u[i] = s[3]; }
        }
      }
      const r = this.way[k] ? [] : this.rod(k);
      for (let i = 0; i < r.length; i += 3) u[(r[i] * Y + r[i + 1]) * Z + r[i + 2]] = 0;
      return this.solid[k] = u;
    }

    // 부위 k 의 i 번째 그림 = 각도별 도트. 칸을 27조각으로 나눠 거꾸로 모델을 찾는다
    sprite(k, i) {
      if (this.pics[k][i]) return this.pics[k][i];
      const t = this.turns[k].subarray(i * 5, i * 5 + 5);
      if (this.way[k]) return this.pics[k][i] = this.slide(k, t);
      const s = t[4] / 4, M = unquat(t);
      const n = this.part[k], v = this.vox[k], u = this.near(k);
      const r = M.map(m => Math.ceil((Math.abs(m[0]) * n[0] + Math.abs(m[1]) * n[1] + Math.abs(m[2]) * n[2]) / 2 * s + .5));
      const off = M.map(m => Math.floor((Math.abs(m[0]) * n[0] + Math.abs(m[1]) * n[1] + Math.abs(m[2]) * n[2]) * s + .5 + TINY) % 2 / 2);   // 크기가 홀수인 축은 반 칸 비킨다
      const D = r.map(a => 2 * a + 1), G = new Uint8Array(D[0] * D[1] * D[2]), tone = new Uint8Array(INNER + 1);
      const h = n.map(a => a / 2 + 1e-6), far = .87 / s;
      const sub = SUB.map(d => [0, 1, 2].map(j => (M[0][j] * d[0] + M[1][j] * d[1] + M[2][j] * d[2]) / s));
      // 빠르게: 칸마다 배열을 새로 만들지 않는다. 더하고 곱하는 차례는 예전과 똑같아 같은 칸이 나온다
      const N0 = n[0], N1 = n[1], N2 = n[2], h0 = h[0], h1 = h[1], h2 = h[2], Q = Float64Array.from(sub.flat()), hit = new Uint8Array(27);
      const [[m00, m01, m02], [m10, m11, m12], [m20, m21, m22]] = M, fl = Math.floor;
      for (let X = 0, g = 0; X < D[0]; X++) {
        const e0 = X - r[0] + .5 - off[0];
        for (let Y = 0; Y < D[1]; Y++) {
          const e1 = Y - r[1] + .5 - off[1];
          for (let Z = 0; Z < D[2]; Z++, g++) {
            const e2 = Z - r[2] + .5 - off[2];
            const a = (m00 * e0 + m10 * e1 + m20 * e2) / s + h0, b = (m01 * e0 + m11 * e1 + m21 * e2) / s + h1, c = (m02 * e0 + m12 * e1 + m22 * e2) / s + h2;
            if (a < -far || b < -far || c < -far || a > N0 + far || b > N1 + far || c > N2 + far) continue;
            let full = 0;
            for (let i = 0, q = 0; i < 27; i++, q += 3) {
              const A = fl(a + Q[q]), B = fl(b + Q[q + 1]), C = fl(c + Q[q + 2]);
              const t = A < 0 || B < 0 || C < 0 || A >= N0 || B >= N1 || C >= N2 ? 0 : u[(A * N1 + B) * N2 + C];
              hit[i] = t; tone[t]++; if (t) full++;
            }
            if (full >= FILL) {
              const A = fl(a), B = fl(b), C = fl(c), inside = !(A < 0 || B < 0 || C < 0 || A >= N0 || B >= N1 || C >= N2), at = (A * N1 + B) * N2 + C;
              const mid = inside ? v[at] : 0;
              if (mid && mid < INNER && u[at]) G[g] = mid;
              else {
                let best = 1;
                for (let j = 2; j < INNER; j++) if (tone[j] > tone[best]) best = j;
                G[g] = best;
              }
            }
            for (let i = 0; i < 27; i++) tone[hit[i]] = 0;
          }
        }
      }
      this.lines(k, G, D, r, off, M, s);
      return this.pics[k][i] = { out: this.list(G, D, r), M, s, off };
    }

    // 찬 칸의 목록: 가운데에서 본 자리 x,y,z · 색 · 속 칸인가(여섯 이웃이 다 참)
    list(G, D, r) {
      const out = [], sx = D[1] * D[2], sy = D[2];
      for (let X = 0, g = 0; X < D[0]; X++) for (let Y = 0; Y < D[1]; Y++) for (let Z = 0; Z < D[2]; Z++, g++)
        if (G[g]) out.push(X - r[0], Y - r[1], Z - r[2], G[g], +(X > 0 && Y > 0 && Z > 0 && X < D[0] - 1 && Y < D[1] - 1 && Z < D[2] - 1 &&
          !!(G[g - sx] && G[g + sx] && G[g - sy] && G[g + sy] && G[g - 1] && G[g + 1])));
      return Int16Array.from(out);
    }

    // 얼굴 조각의 그림: 칸을 하나씩 그대로 옮긴다
    slide(k, t) {
      const n = this.part[k], v = this.near(k), P = new Slide(t, this.way[k], n), m = P.m, at = [], r = [0, 0, 0];
      const back = m.map((a, e) => Array.from({ length: a }, (_, i) => a == n[e] ? i : Math.min(Math.floor((i + .5) * n[e] / a + TINY), n[e] - 1)));
      for (let x = 0; x < m[0]; x++) for (let y = 0; y < m[1]; y++) for (let z = 0; z < m[2]; z++) {
        const c = v[(back[0][x] * n[1] + back[1][y]) * n[2] + back[2][z]];
        if (!c) continue;
        const q = P.put([x, y, z]);
        for (let e = 0; e < 3; e++) r[e] = Math.max(r[e], Math.abs(q[e]));
        at.push(q, c);
      }
      const D = r.map(a => 2 * a + 1), G = new Uint8Array(D[0] * D[1] * D[2]);
      for (let i = 0; i < at.length; i += 2) { const q = at[i]; G[((q[0] + r[0]) * D[1] + q[1] + r[1]) * D[2] + q[2] + r[2]] = at[i + 1]; }
      return { out: this.list(G, D, r), M: P.M, s: P.s, off: P.off, P };
    }

    // 가는 줄(활·시위·사슬·자루)은 칸의 가운데를 옮겨 찍고, 이웃하던 두 칸이 떨어지면 사이를 메운다
    lines(k, G, D, r, off, M, s) {
      const R = this.rod(k);
      if (!R.length) return;
      const v = this.vox[k], n = this.part[k], rod = new Uint8Array(v.length), id = (x, y, z) => (x * n[1] + y) * n[2] + z;
      const put = (x, y, z) => { const p = [x + .5 - n[0] / 2, y + .5 - n[1] / 2, z + .5 - n[2] / 2]; return M.map((m, e) => (m[0] * p[0] + m[1] * p[1] + m[2] * p[2]) * s + off[e]); };
      const ink = (p, col) => {
        const c = p.map((x, e) => Math.floor(x + TINY) + r[e]);
        if (c.some((x, e) => x < 0 || x >= D[e])) return;
        const g = (c[0] * D[1] + c[1]) * D[2] + c[2];
        if (!G[g]) G[g] = col;
      };
      for (let i = 0; i < R.length; i += 3) { const j = id(R[i], R[i + 1], R[i + 2]); rod[j] = 1; ink(put(R[i], R[i + 1], R[i + 2]), v[j]); }
      for (let x = 0, i = 0; x < n[0]; x++) for (let y = 0; y < n[1]; y++) for (let z = 0; z < n[2]; z++, i++) if (v[i]) for (const d of AHEAD) {
        const a = x + d[0], b = y + d[1], c = z + d[2];
        if (a < 0 || b < 0 || c < 0 || a >= n[0] || b >= n[1] || c >= n[2]) continue;
        const j = id(a, b, c);
        if (!v[j] || !(rod[i] || rod[j])) continue;
        const p = put(x, y, z), q = put(a, b, c);
        if (p.some((e, t) => Math.abs(Math.floor(e + TINY) - Math.floor(q[t] + TINY)) > 1)) ink(p.map((e, t) => (e + q[t]) / 2), v[rod[i] ? i : j]);
      }
    }

    // 줄(시위·사슬): 부위에 묶은 매듭점 사이를 장면마다 곧게 긋는다(빈 칸에만)
    lace(use, V, lo, n, st) {
      for (const h of this.cord || []) {
        if (h.p.some(q => !use[q[0]])) continue;
        const P = h.p.map(([k, ...x]) => { const { M, s, off } = use[k].S; return M.map((m, e) => (m[0] * x[0] + m[1] * x[1] + m[2] * x[2]) / 16 * s + use[k].a[e] + off[e] - lo[e]); });
        let i = 0;
        for (let j = 1; j < P.length; j++) {
          const p = P[j - 1], way = P[j].map((x, e) => x - p[e]), far = way.map(Math.abs), top = Math.max(...far), a = far.findIndex(x => x > top - TINY), N = Math.max(1, Math.ceil(top - TINY));
          for (let t = j > 1 ? 1 : 0; t <= N; t++) {
            const c = p.map((x, e) => Math.floor(x + way[e] * t / N + TINY)), all = [c];
            i++;
            if (h.fat && i % h.fat) for (let e = 0; e < 3; e++) if (e != a) for (const d of [1, -1]) all.push(c.map((x, q) => q == e ? x + d : x));
            for (const w of all) {
              if (w.some((x, e) => x < GAP || x >= n[e] - GAP)) continue;
              const g = w[0] * st[0] + w[1] * st[1] + w[2];
              if (!V[g]) V[g] = h.c[i % h.c.length];
            }
          }
        }
      }
    }

    // 얼굴의 칸을 장면에 찍는다: 깃·수염이 얼굴 앞을 덮었으면 그 겉에. front: 1 앞을 가리는 부위(팔·무기)의 칸, 2 머리채의 칸
    spots(use, V, lo, n, front) {
      const rows = this.mark.filter(h => use[h.k]?.S.P).map(h => {
        const { S: { P }, a } = use[h.k], at = [];
        for (let i = 0; i < h.c.length; i += 4) at.push([P.move([h.c[i], h.c[i + 1], h.c[i + 2]]).map((x, e) => x + a[e] - lo[e]), h.c[i + 3]]);
        return { t: h.t, F: P.front, at };
      });
      const see = (w, F, t) => {                          // 얼굴의 칸에서 앞으로 t 칸: 찬 칸이면 그 번호
        const x = w[0] + F[0] * t, y = w[1] + F[1] * t, z = w[2] + F[2] * t;
        if (x < 0 || y < 0 || z < 0 || x >= n[0] || y >= n[1] || z >= n[2]) return -1;
        const g = (x * n[1] + y) * n[2] + z;
        return V[g] ? g : -1;
      };
      for (const { F, at } of rows) for (const [w] of at) for (let t = 1; t <= HAIR; t++) {      // 얼굴 앞으로 쏟아진 머리채는 걷어낸다
        const g = see(w, F, t);
        if (g >= 0 && front[g] == 2) V[g] = 0;
      }
      for (const { t: ahead, F, at } of rows) for (const [w, col] of at) for (let t = ahead; t >= DEEP_LOOK; t--) {   // 앞에서 안으로, 처음 만나는 칸
        const g = see(w, F, t);
        if (g < 0) continue;
        if (front[g] != 1) V[g] = col;
        break;
      }
    }

    // 천 띠: 장면의 매듭 사이를 매끄럽게 이어 한 칸 두께로 → [x,y,z,색, …] (cloth.py 의 dots 와 같은 셈, 더하는 차례까지)
    ribbon(c, f) {
      const o = this.clip[c], out = [], N = o.band.length / o.ms.length, floor = Math.floor, abs = Math.abs, sqrt = Math.sqrt;
      let i = f * N;
      for (const h of this.cloth) {
        const n = h.n, K = Array.from({ length: n }, (_, j) => [0, 1].map(s => [0, 1, 2].map(e => o.band[i + (j * 2 + s) * 3 + e] / FINE + o.root[f * 3 + e]))), box = new Map();
        i += n * 6;
        if (o.pic[f * this.K + h.k] < 0 || this.bare?.[h.k]) continue;
        const rom = ([a, b, c, d], s, f) => [0, 1, 2].map(e => b[s][e] + .5 * f * ((c[s][e] - a[s][e]) + f * ((2 * a[s][e] - 5 * b[s][e] + 4 * c[s][e] - d[s][e]) + f * (3 * (b[s][e] - c[s][e]) + d[s][e] - a[s][e]))));
        for (let j = 0; j < n - 1; j++) {
          const four = [K[Math.max(j - 1, 0)], K[j], K[j + 1], K[Math.min(j + 2, n - 1)]];
          const d = [0, 1, 2].map(e => (K[j + 1][0][e] + K[j + 1][1][e] - K[j][0][e] - K[j][1][e]) / 2);
          const far = sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]), m = Math.max(2, Math.ceil(far * 3 - TINY));
          for (let a = 0; a < m; a++) {
            const t = (a + .5) / m, u = Math.min((a + .6) / m, 1), p = rom(four, 0, t), q = rom(four, 1, t), r = rom(four, 0, u), s = rom(four, 1, u);
            const x = q.map((v, e) => v - p[e]), y = r.map((v, e) => (v + s[e]) / 2 - (p[e] + q[e]) / 2);
            const wide = sqrt(x[0] * x[0] + x[1] * x[1] + x[2] * x[2]), g = [y[1] * x[2] - y[2] * x[1], y[2] * x[0] - y[0] * x[2], y[0] * x[1] - y[1] * x[0]];
            const up = abs(g[2]) / (sqrt(g[0] * g[0] + g[1] * g[1] + g[2] * g[2]) + 1e-9), w = Math.max(3, Math.ceil(wide * 4 - TINY)), area = far / m * wide / w;
            for (let b = 0; b < w; b++) {
              const v = (b + .5) / w, X = floor(p[0] + x[0] * v + TINY), Y = floor(p[1] + x[1] * v + TINY), Z = Math.max(floor(p[2] + x[2] * v + TINY), 0);      // 바닥에 끌리는 천은 바닥에 깐다
              const key = ((X + 512) * 1024 + Y + 512) * 1024 + Z;
              let k = box.get(key);
              if (!k) box.set(key, k = [X, Y, Z, 0, 0, false]);
              k[3] += area; k[4] += area * (h.w ? +(v < h.w) : up); k[5] ||= b == w >> 1;
            }
          }
        }
        for (const [X, Y, Z, a, s, mid] of box.values()) if (a >= NEED - TINY || mid && a >= CORE - TINY) out.push(X, Y, Z, h.c[s / a > LIGHT ? 0 : 1]);
      }
      return out;
    }

    /* 장비를 바꿔 낀 영웅. 벗긴 부위는 안 그리고, 새로 쥔 것은 쥐는 자리(hold)의 부위를 따라 움직인다 */
    wear({ off = [], R, L, shield } = {}) {
      const H = Object.create(this), add = [];
      if (R !== undefined || L !== undefined) off = [...off, '무기'];       // 한 손을 바꾸면 두 손 무기도 내려놓는다
      if (shield !== undefined) off = [...off, '방패'];
      for (const [t, at] of [[R, '무기R'], [L, '무기L'], [shield, this.hold['방패L'] ? '방패L' : this.hold['방패R'] ? '방패R' : '무기L']])
        if (t && this.hold[at]) add.push([t, this.hold[at]]);
      H.base = this; H.bare = this.limb.map(n => off.includes(n));
      H.pal = this.pal.slice(); H.tint = null; H.seen = new Map();
      H.part = this.part.slice(); H.vox = this.vox.slice(); H.more = [];
      H.turns = this.turns.slice(); H.pics = this.pics.slice(); H.solid = this.solid.slice(); H.rods = this.rods.slice(); H.way = this.way.slice();
      for (const [t, { k, at, axis: M }] of add) {
        // 표준 자리의 칸 i → 부위의 축으로 (M 은 줄마다 표준의 x,y,z 축이 부위의 어느 쪽인가)
        const turn = p => [0, 1, 2].map(e => p[0] * M[0][e] + p[1] * M[1][e] + p[2] * M[2][e]);
        const n = turn(t.n).map(Math.abs), V = new Uint8Array(n[0] * n[1] * n[2]), to = new Map();
        const tone = c => {                               // 공용 색 번호 → 이 영웅의 색 번호 (없으면 더하고, 꽉 차면 가까운 것)
          if (to.has(c)) return to.get(c);
          const q = t.pal[c - 1], far = H.pal.map(p => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2);
          let i = far.indexOf(Math.min(...far));
          if (far[i] > 12 && H.pal.length < INNER - 1) i = H.pal.push(q) - 1;
          to.set(c, i + 1);
          return i + 1;
        };
        for (let x = 0, i = 0; x < t.n[0]; x++) for (let y = 0; y < t.n[1]; y++) for (let z = 0; z < t.n[2]; z++, i++) if (t.vox[i]) {
          const q = turn([x + .5 - t.n[0] / 2, y + .5 - t.n[1] / 2, z + .5 - t.n[2] / 2]).map((a, e) => Math.round(a + n[e] / 2 - .5));
          V[(q[0] * n[1] + q[1]) * n[2] + q[2]] = tone(t.vox[i]);
        }
        const mid = turn(t.n.map((a, e) => a / 2 - t.grip[e])).map((a, e) => a + at[e]);
        H.more.push({ k, mid, j: H.part.length });
        H.part.push(n); H.vox.push(V); H.way.push(0); H.turns.push(this.turns[k]); H.pics.push([]);
      }
      return H;
    }

    grid(c, f) {
      const K = this.K, o = this.clip[c], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, 1], use = [];
      for (let k = 0; k < K; k++) {
        const i = o.pic[f * K + k];
        if (i < 0 || this.bare?.[k]) continue;
        use[k] = { S: this.sprite(k, i), a: o.at.subarray((f * K + k) * 3, (f * K + k) * 3 + 3) };
      }
      for (const m of this.more || []) {                  // 새로 쥔 것: 따라가는 부위의 자리 + 쥐는 자리만큼
        const i = o.pic[f * K + m.k];
        if (i < 0) continue;
        const S = this.sprite(m.j, i), B = this.sprite(m.k, i), a = o.at.subarray((f * K + m.k) * 3, (f * K + m.k) * 3 + 3);
        use[m.j] = { S, a: S.M.map((r, e) => Math.round(a[e] + B.off[e] + (r[0] * m.mid[0] + r[1] * m.mid[1] + r[2] * m.mid[2]) * S.s - S.off[e])) };
      }
      for (const u of use) {
        if (!u) continue;
        const { S, a } = u;
        for (let j = 0; j < S.out.length; j += 5) if (S.out[j + 2] + a[2] >= 0) for (let e = 0; e < 3; e++) {     // 바닥 아래는 버린다
          const q = S.out[j + e] + a[e];
          if (q < lo[e]) lo[e] = q;
          if (q >= hi[e]) hi[e] = q + 1;
        }
      }
      const soft = o.band ? this.ribbon(c, f) : [];
      for (let j = 0; j < soft.length; j += 4) for (let e = 0; e < 3; e++) { lo[e] = Math.min(lo[e], soft[j + e]); hi[e] = Math.max(hi[e], soft[j + e] + 1); }
      lo[2] = Math.max(lo[2], 0);
      if (lo[0] > hi[0] || lo[2] >= hi[2]) return { lo: [0, 0, 0], n: [1, 1, 1], v: new Uint8Array(1) };
      // 둘레에 GAP 칸의 빈 자리를 두면 이웃을 볼 때 끝을 안 따져도 된다
      for (let e = 0; e < 3; e++) { lo[e] -= GAP; hi[e] += GAP; }
      const n = hi.map((b, e) => b - lo[e]), st = [n[1] * n[2], n[2], 1], V = new Uint8Array(n[0] * n[1] * n[2]), front = new Uint8Array(V.length);
      for (const [k, u] of use.entries()) {
        if (!u) continue;
        const { S, a } = u, A = S.out, hide = k >= K || HIDE.test(this.limb[k]) ? 1 : this.hair.includes(k) ? 2 : 0;
        for (let j = 0; j < A.length; j += 5) {
          const z = A[j + 2] + a[2];
          if (z < 0) continue;
          const g = (A[j] + a[0] - lo[0]) * st[0] + (A[j + 1] + a[1] - lo[1]) * st[1] + z - lo[2];
          if (!A[j + 4] || !V[g]) { V[g] = A[j + 3]; front[g] = hide; }        // 속 칸은 다른 부위의 겉칸을 덮지 않는다
        }
      }
      this.mend(use, V, lo, n, st);
      this.lace(use, V, lo, n, st);
      this.spots(use, V, lo, n, front);
      for (let j = 0; j < soft.length; j += 4) {          // 천은 빈 칸에만
        const g = (soft[j] - lo[0]) * st[0] + (soft[j + 1] - lo[1]) * st[1] + soft[j + 2] - lo[2];
        if (!V[g]) V[g] = soft[j + 3];
      }
      return { lo, n, v: V };
    }

    // 관절: 꺾여 벌어진 자리를 관절 구슬로 채우고, 그 둘레의 작은 틈은 마주 보는 두 쪽이 다 찬 축이 둘이면 메운다
    mend(use, V, lo, n, st) {
      const J = this.joints;
      for (let j = 0; j < J.length; j += 11) {
        const A = use[J[j]], B = use[J[j + 1]];
        if (!A || !B) continue;
        const end = (u, q) => [0, 1, 2].map(e => (u.S.M[e][0] * J[q] + u.S.M[e][1] * J[q + 1] + u.S.M[e][2] * J[q + 2]) / 16 * u.S.s + u.a[e] + u.S.off[e] - lo[e]);
        const a = end(A, j + 2), b = end(B, j + 5), m = a.map((x, e) => (x + b[e]) / 2), way = b.map((x, e) => x - a[e]);
        const core = J[j + 9] / 16 * Math.min(1, A.S.s, B.S.s), far = Math.sqrt(way[0] ** 2 + way[1] ** 2 + way[2] ** 2);
        if (far > core + APART + TINY) continue;                 // 일부러 떨어뜨린 부위(쇠사슬·던진 무기)
        const r = J[j + 8] / 16 + far / 2, R = Math.max(r, core + far / 2), hit = [], long = Math.max(far * far, 1e-9);
        const s = m.map(x => Math.max(GAP, Math.floor(x - R))), e = m.map((x, i) => Math.min(n[i] - GAP, Math.ceil(x + R) + 1));
        const [m0, m1, m2] = m, [a0, a1, a2] = a, [w0, w1, w2] = way, [s0, s1] = st, ball = r * r - TINY, rod = core * core - TINY, col0 = J[j + 10];
        for (let x = s[0]; x < e[0]; x++) for (let y = s[1]; y < e[1]; y++) for (let z = s[2]; z < e[2]; z++) {     // 빠르게: 배열 없이 같은 셈
          const g = x * s0 + y * s1 + z;
          if (V[g]) continue;
          const q0 = x + .5, q1 = y + .5, q2 = z + .5;
          if ((q0 - m0) ** 2 + (q1 - m1) ** 2 + (q2 - m2) ** 2 < ball) {
            let votes = 0, col = 0;
            for (let i = 0; i < 3; i++) {
              const d = st[i], up = V[g + d] || V[g + 2 * d], dn = V[g - d] || V[g - 2 * d];
              if (up && dn) { votes++; col ||= up; }
            }
            if (votes >= VOTE) { hit.push(g, col); continue; }
          }
          const p0 = q0 - a0, p1 = q1 - a1, p2 = q2 - a2, t = Math.min(1, Math.max(0, (p0 * w0 + p1 * w1 + p2 * w2) / long));
          if ((p0 - t * w0) ** 2 + (p1 - t * w1) ** 2 + (p2 - t * w2) ** 2 < rod) hit.push(g, col0);
        }
        for (let i = 0; i < hit.length; i += 2) V[hit[i]] = hit[i + 1];
      }
    }

    // 겉면 = 같은 색끼리 합친 네모 (아래 quads). 한 번 만들면 적어 둔다
    faces(c, f) {
      const key = c * 4096 + f;
      let o = this.seen.get(key);
      if (o) return o;
      o = quads(this.grid(c, f));
      this.seen.set(key, o);
      return o;
    }

    // 엔진에 바로 넣는 삼각형 (아래 mesh). 칸 단위 · z 위 · 영웅은 -y 를 본다
    mesh(c, f) { return mesh(this.faces(c, f), this.pal); }

    // 스킬의 시간줄. 되풀이 도막은 정해진 시간만큼(없으면 두 번), 끝나면 전투 자세로 rest ms
    line(skill, rest = 700) {
      const list = [];
      let e = 0, s = -1, was = null;
      const run = (c, ms, loop, s) => {
        const o = this.clip[c];
        for (let i = 0; ms > 0; i++) {
          const F = o.ms.length, d = !loop && i >= F - 1 ? ms : Math.min(ms, o.ms[i % F]);
          list.push({ c, f: loop ? i % F : Math.min(i, F - 1), e: e += d, s });
          ms -= d;
        }
      };
      for (const t of skill.step) {
        const back = t.role == '돌아오기';
        if (!back && t.ko != was) { s++; was = t.ko; }
        if (t.c < 0) list.push({ c: -1, f: 0, e: e += t.ms, s });
        else run(t.c, t.ms || this.clip[t.c].total * (t.loop ? 2 : 1), t.loop, back ? -1 : s);
      }
      const r = this.mini.find(m => m.ko == '서 있기');
      if (rest && r) run(r.c, rest, true, -1);
      return { list, total: e };
    }
  }

  /* 칸 묶음 {lo, n, v} (영웅의 grid 든, 손으로 만든 건물이든) → 겉면 네모들. 보이는 면만 남기고(이웃이 찬 면은 버림),
     같은 방향·같은 평면·같은 색으로 이웃한 면을 큰 네모로 합친다(greedy meshing). 색이 면마다 한 가지라 합쳐도 그림은 같다.
     네모 하나 = 여섯 바이트 [첫 칸 x,y,z (묶음 안의 자리) · 방향*32+색 · 다음 두 축으로 몇 칸]. 방향 0 +x 1 -x 2 +y 3 -y 4 +z 5 -z,
     다음 두 축은 방향의 축이 x 면 y·z, y 면 z·x, z 면 x·y. 방향끼리 모아 적는다(side[i] 부터 side[i+1] 앞까지가 SIDES[i] 쪽).
     → {lo, a: 네모들, n: 네모 수, side}. 묶음의 크기는 축마다 255 칸까지 */
  const quads = ({ lo, n, v }) => {
    const [X, Y, Z] = n, st = [Y * Z, Z, 1], side = [0], list = [[], [], [], [], [], []], used = new Uint8Array(v.length), touched = [];
    for (let x = 0, g = 0; x < X; x++) for (let y = 0; y < Y; y++) for (let z = 0; z < Z; z++, g++) {     // 한 번 훑어 방향마다 겉면이 있는 칸의 [평면,첫 축,둘째 축]
      if (!v[g]) continue;
      if (x == X - 1 || !v[g + st[0]]) list[0].push(x << 16 | y << 8 | z);
      if (!x || !v[g - st[0]]) list[1].push(x << 16 | y << 8 | z);
      if (y == Y - 1 || !v[g + st[1]]) list[2].push(y << 16 | z << 8 | x);
      if (!y || !v[g - st[1]]) list[3].push(y << 16 | z << 8 | x);
      if (z == Z - 1 || !v[g + 1]) list[4].push(z << 16 | x << 8 | y);
      if (!z || !v[g - 1]) list[5].push(z << 16 | x << 8 | y);
    }
    let out = new Uint8Array(6144), at = 0;
    for (const d of SIDES) {
      const x = d >> 1, U = (x + 1) % 3, W = (x + 2) % 3, bit = 1 << d, sx = st[x], su = st[U], sw = st[W], nu = n[U], nw = n[W], L = list[d];
      const edge = d & 1 ? 0 : n[x] - 1, step = d & 1 ? -sx : sx;
      const key = x ? Int32Array.from(L).sort() : L;          // 평면 · 첫 축 · 둘째 축 차례로 (네모를 왼쪽 위부터 키운다). x 쪽은 훑은 차례가 곧 그 차례
      for (let q = 0; q < key.length; q++) {
        const k = key[q], i = k >> 16, a = k >> 8 & 255, b = k & 255, g0 = i * sx + a * su + b * sw, c = v[g0], open = i == edge;
        if (used[g0] & bit) continue;
        const face = g => v[g] == c && (open || !v[g + step]) && !(used[g] & bit);
        let w = 1, h = 1;
        while (b + w < nw && face(g0 + w * sw)) w++;
        grow: for (; a + h < nu; h++) for (let j = 0, g = g0 + h * su; j < w; j++, g += sw) if (!face(g)) break grow;
        for (let y = 0; y < h; y++) for (let j = 0; j < w; j++) { const g = g0 + y * su + j * sw; used[g] |= bit; touched.push(g); }
        if (at + 6 > out.length) { const t = new Uint8Array(out.length * 2); t.set(out); out = t; }
        out[at + x] = i; out[at + U] = a; out[at + W] = b; out[at + 3] = d << 5 | c; out[at + 4] = h; out[at + 5] = w;
        at += 6;
      }
      side.push(at / 6);
    }
    return { lo, a: out.slice(0, at), n: at / 6, side };
  };

  /* 네모들 → 어느 엔진에나 넣는 삼각형: 네모마다 꼭짓점 넷·삼각형 둘(바깥에서 보면 반시계).
     pos 꼭짓점 x,y,z (칸, lo 를 더한 진짜 자리) · dir 꼭짓점의 방향(0~5, 법선은 이것으로 · 없으면 엔진이 면으로 셈) ·
     col 꼭짓점의 색 r,g,b (pal 을 주면, 0~255) · ci 색 번호(1~) · ind 삼각형. 좌표는 z 위 — y 위 엔진은 (x, z, -y) 로 바꿔 넣는다 */
  const mesh = (o, pal) => {
    const N = o.n * 4, pos = new Int16Array(N * 3), dir = new Uint8Array(N), ci = new Uint8Array(N), col = pal ? new Uint8Array(N * 3) : null;
    const ind = N > 65535 ? new Uint32Array(o.n * 6) : new Uint16Array(o.n * 6), A = o.a, lo = o.lo;
    for (let i = 0; i < o.n; i++) {
      const p = i * 6, d = A[p + 3] >> 5, c = A[p + 3] & 31, x = d >> 1, U = (x + 1) % 3, W = (x + 2) % 3, plus = !(d & 1);
      const corner = [[0, 0], [1, 0], [1, 1], [0, 1]];
      for (let k = 0; k < 4; k++) {
        const v = i * 4 + k, q = [A[p], A[p + 1], A[p + 2]];
        if (plus) q[x] += 1;
        q[U] += corner[k][0] * A[p + 4]; q[W] += corner[k][1] * A[p + 5];
        for (let e = 0; e < 3; e++) pos[v * 3 + e] = q[e] + lo[e];
        dir[v] = d; ci[v] = c;
        if (col) for (let e = 0; e < 3; e++) col[v * 3 + e] = pal[c - 1][e];
      }
      const b = i * 4, t = i * 6;     // + 쪽 면은 (U, W) 차례가 바깥에서 반시계, - 쪽은 거꾸로
      if (plus) ind.set([b, b + 1, b + 2, b, b + 2, b + 3], t); else ind.set([b, b + 2, b + 1, b, b + 3, b + 2], t);
    }
    return { pos, dir, ci, col, ind };
  };

  const open = async bytes => new Hero(new Uint8Array(await new Response(
    new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()));
  const load = async url => {
    const r = await fetch(url);
    if (!r.ok) throw new Error(url + ' 을(를) 못 읽음: ' + r.status);
    return open(await r.arrayBuffer());
  };
  // 장비 묶음 (gear.py 가 만든다). 주소나 바이트
  const gears = async src => {
    const b = typeof src == 'string' ? await (await fetch(src)).arrayBuffer() : src;
    const raw = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
    const len = new DataView(raw.buffer).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + len)));
    let p = 4 + len;
    return h.item.map(t => ({ ...t, pal: h.pal, vox: raw.subarray(p, p += t.n[0] * t.n[1] * t.n[2]) }));
  };

  // ------------------------------------------------------------------ 그리기 (WebGL2)
  const VS = `#version 300 es
precision highp float;precision highp int;
in uvec4 a;in uvec2 b;uniform mat4 m;uniform vec3 off,lo,at,ring;uniform vec2 yaw;uniform vec3 pal[31];uniform uint lit;out vec3 v;
const vec2 Q[6]=vec2[6](vec2(0,0),vec2(1,0),vec2(1,1),vec2(0,0),vec2(1,1),vec2(0,1));
vec3 turn(vec3 p){return vec3(yaw.x*p.x-yaw.y*p.y,yaw.y*p.x+yaw.x*p.y,p.z);}
void main(){int f=int(a.w>>5u),x=f>>1;vec3 q=vec3(a.xyz);vec2 c=Q[gl_VertexID%6];float e=float(gl_VertexID/6)*6.2831853/ring.z;   // 선: 여섯 꼭짓점마다 둘레의 다음 자리로
  if((f&1)==0)q[x]+=1.;q[(x+1)%3]+=c.x*float(b.x);q[(x+2)%3]+=c.y*float(b.y);
  vec3 n=vec3(0);n[x]=(f&1)==0?1.:-1.;n=turn(n);       // 밝기: 위 1 · 앞뒤 .9 · 옆 .78 · 아래 .55 (스스로 빛나는 색은 어느 면이나 1)
  uint i=a.w&31u;v=pal[i]*(((lit>>i)&1u)==1u?1.:dot(n*n,vec3(.78,.9,n.z>0.?1.:.55)));
  gl_Position=m*vec4(turn(q+lo)+at,1);gl_Position.xyz+=off+vec3(cos(e)*ring.x,sin(e)*ring.y,0);}`;
  const FS = `#version 300 es
precision mediump float;in vec3 v;uniform vec4 paint;out vec4 o;
void main(){o=vec4(mix(v,paint.rgb,paint.a),1);}`;
  // 이펙트 칸(hero.fx): 빛 칸은 면 방향 밝기 없이 고르게. 구체는 비눗방울처럼 가장자리만 진하게 — 비침 = mix(가운데, 가장자리, (1 − |겉면 방향·보는 방향|)²)
  const FXV = `#version 300 es
precision highp float;precision highp int;
in uvec4 a;in uvec2 b;uniform mat4 m;uniform vec3 lo,at,sc,vd;uniform vec2 yaw,fr;uniform float s;uniform vec3 pal[31];out vec3 v;out float fa;
const vec2 Q[6]=vec2[6](vec2(0,0),vec2(1,0),vec2(1,1),vec2(0,0),vec2(1,1),vec2(0,1));
vec3 turn(vec3 p){return vec3(yaw.x*p.x-yaw.y*p.y,yaw.y*p.x+yaw.x*p.y,p.z);}
void main(){int f=int(a.w>>5u),x=f>>1;vec3 q=vec3(a.xyz);vec2 c=Q[gl_VertexID%6];
  if((f&1)==0)q[x]+=1.;q[(x+1)%3]+=c.x*float(b.x);q[(x+2)%3]+=c.y*float(b.y);
  v=pal[a.w&31u];gl_Position=m*vec4(turn((q+lo)*s)+at,1);
  fa=1.;if(fr.y>=0.){float r=1.-abs(dot(normalize(vec3(a.xyz)+.5+lo-sc),vd));fa=mix(fr.x,fr.y,r*r);}}`;
  const FXF = `#version 300 es
precision mediump float;in vec3 v;in float fa;out vec4 o;void main(){o=vec4(v,fa);}`;
  const rgb = s => [1, 3, 5].map(i => parseInt(s.substr(i, 2), 16) / 255);

  class Painter {
    constructor(canvas, opt = {}) {
      const gl = this.gl = canvas.getContext('webgl2', { antialias: true, stencil: true, ...opt });
      const p = gl.createProgram();
      for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
        const o = gl.createShader(t);
        gl.shaderSource(o, s); gl.compileShader(o);
        if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o));
        gl.attachShader(p, o);
      }
      gl.linkProgram(p); gl.useProgram(p); this.p = p;
      this.u = Object.fromEntries(['m', 'off', 'lo', 'at', 'yaw', 'pal', 'paint', 'ring', 'lit'].map(n => [n, gl.getUniformLocation(p, n)]));
      this.la = gl.getAttribLocation(p, 'a'); this.lb = gl.getAttribLocation(p, 'b');
      for (const l of [this.la, this.lb]) { gl.enableVertexAttribArray(l); gl.vertexAttribDivisor(l, 1); }
      this.tile = this.buffer(new Uint8Array([0, 0, 0, 4 << 5, 1, 1]));
      this.deep = 400;                                    // 앞뒤로 이만큼(칸)까지 그린다
      this.k = 1; gl.uniform3f(this.u.ring, 0, 0, 1);    // 한 번에 몇 벌(선을 그을 때만 여럿)
    }

    at(p) {                                               // 네모 p 부터 읽게: 여섯 바이트마다 [x,y,z,방향·색] [두 축의 길이]
      const gl = this.gl;
      gl.vertexAttribIPointer(this.la, 4, gl.UNSIGNED_BYTE, 6, p * 6); gl.vertexAttribIPointer(this.lb, 2, gl.UNSIGNED_BYTE, 6, p * 6 + 4);
    }

    buffer(data) {
      const gl = this.gl, b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      return b;
    }

    clear(color = [.361, .38, .459]) {
      const gl = this.gl;
      gl.disable(gl.SCISSOR_TEST); gl.depthMask(true); gl.enable(gl.DEPTH_TEST); gl.clearColor(...color, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    }

    // view 로 잡은 네모 안만 지운다 (그 칸만 다시 그릴 때. 캔버스는 preserveDrawingBuffer 로)
    wipe(color) { const gl = this.gl; gl.clearColor(...color, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT); }

    // x,y,w,h: 캔버스 화소(왼쪽 위부터) · az 옆으로 도는 각 · el 위에서 보는 각(라디안) · px 한 칸의 화소 · at 화면 가운데의 칸
    view({ x = 0, y = 0, w, h, az = .49, el = .24, px, at = [0, 0, 12] }) {
      const gl = this.gl, H = gl.canvas.height, sa = Math.sin(az), ca = Math.cos(az), se = Math.sin(el), ce = Math.cos(el);
      const d = [sa * ce, -ca * ce, se], R = [[ca, sa, 0].map(e => e * 2 * px / w), [-sa * se, ca * se, ce].map(e => e * 2 * px / h), d.map(e => -e / this.deep)];
      const m = new Float32Array(16);
      for (let a = 0; a < 3; a++) {
        for (let b = 0; b < 3; b++) m[b * 4 + a] = R[a][b];
        m[12 + a] = -(R[a][0] * at[0] + R[a][1] * at[1] + R[a][2] * at[2]);
      }
      m[15] = 1;
      gl.enable(gl.SCISSOR_TEST); gl.viewport(x, H - y - h, w, h); gl.scissor(x, H - y - h, w, h);
      gl.uniformMatrix4fv(this.u.m, false, m);
      // 안쪽 선은 비스듬히 볼 때만: 앞·옆·뒤·위에서 15도 안이면 없고 22도를 넘으면 다 나온다
      const lean = Math.acos(Math.min(1, Math.max(...d.map(Math.abs)))) * 180 / Math.PI;
      this.now = { w, h, px, d, m, lean: Math.max(0, Math.min(1, (lean - 15) / 7)) };
    }

    // 바닥 네모 (가운데 x,y · 한 변 size 칸)
    floor(size, color, x = 0, y = 0) {
      const gl = this.gl, u = this.u;
      gl.depthMask(false); gl.uniform3f(u.off, 0, 0, 0); gl.uniform4f(u.paint, ...color, 1);
      gl.uniform2f(u.yaw, size, 0); gl.uniform3f(u.lo, -.5, -.5, -1.02); gl.uniform3f(u.at, x, y, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.tile); this.at(0);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, 1);
      gl.depthMask(true);
    }

    skin({ hero, c, f }, at, yaw) {                       // 도트 한 덩이를 그리는 함수
      if (c < 0) return () => {};
      const gl = this.gl, u = this.u, o = hero.faces(c, f), own = o.gpu ??= new Map();
      if (!own.has(this)) own.set(this, this.buffer(o.a));
      const b = own.get(this), cy = Math.cos(yaw), sy = Math.sin(yaw), e = this.now.d, X = cy * e[0] + sy * e[1], Y = cy * e[1] - sy * e[0], run = [];
      SIDES.forEach((s, i) => {                           // 눈을 보는 쪽의 면만, 이어진 것은 한 번에
        if ([X, -X, Y, -Y, e[2], -e[2]][s] <= 1e-6 || o.side[i] == o.side[i + 1]) return;
        if (run.length && run.at(-1)[1] == o.side[i]) run.at(-1)[1] = o.side[i + 1]; else run.push([o.side[i], o.side[i + 1]]);
      });
      const tint = hero.tint ??= new Float32Array([0, 0, 0, ...hero.pal.flat().map(e => e / 255)]);
      const lit = hero.lit ??= (hero.glow || []).reduce((m, i) => (m | 1 << i + 1) >>> 0, 0);   // 스스로 빛나는 색: 색 번호(1~30)마다 한 비트
      return () => {
        gl.uniform3fv(u.pal, tint); gl.uniform1ui(u.lit, lit); gl.uniform3f(u.lo, ...o.lo); gl.uniform3f(u.at, ...at);
        gl.uniform2f(u.yaw, cy, sy); gl.bindBuffer(gl.ARRAY_BUFFER, b);
        for (const [p, q] of run) { this.at(p); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6 * this.k, q - p); }
      };
    }

    /* units: [{hero, c, f, at:[x,y,z], yaw(라디안), mount:{hero,c,f}}]. 먼 것부터 그린다.
       ink 선 색: 'own' 이웃한 도트의 색을 어둡게(dark 배) | '#rrggbb' 한 색으로 · width 바깥 선 굵기(칸: 굵게 0.5 · 얇게 0.2) ·
       rim 예전 꼴의 굵기(1.8 = 0.8칸, 주면 width 대신) · min 가장 가는 선(화소) · inner 안쪽 선은 바깥의 몇 배 ·
       line: 'auto' 방향 따라 | 'out' 바깥만 | 'both' 바깥+안쪽 | 'none' · quick 돌리는 동안처럼 잠깐 볼 때: 선을 덜 겹쳐 긋는다 */
    draw(units, { ink = 'own', dark = .26, width = .5, rim, inner = .45, line = 'auto', min = 1.2, quick = false } = {}) {
      const gl = this.gl, u = this.u, { w, h, px, d, lean } = this.now, own = ink == 'own', pen = own ? [0, 0, 0, 1 - dark] : [...rgb(ink), 1];
      const depth = q => { const a = q.at || [0, 0, 0]; return a[0] * d[0] + a[1] * d[1] + a[2] * d[2]; };
      const t = Math.max(px * (rim == null ? width : rim * 24 / 55), min), cell = 1 / this.deep, thin = inner * ({ auto: lean, both: 1 }[line] ?? 0);
      // 선 = 모델을 둘레 n 곳으로 옮겨 그린 것. 옮긴 자리 사이가 벌면 모서리마다 톱니(깊이 ≈ π·굵기/n 화소)가 생기므로
      // 굵을수록 n 을 늘려 톱니를 반 화소 안으로. n 벌은 한 번의 그리기로 그린다(꼭짓점 번호가 몇 번째 자리인지 알려 준다)
      const ring = (t, z, what) => {
        const n = Math.min(quick ? 32 : 256, Math.max(8, Math.ceil(2 * Math.PI * t)));
        gl.uniform3f(u.off, 0, 0, z * cell); gl.uniform3f(u.ring, t * 2 / w, t * 2 / h, n); this.k = n;
        what();
        gl.uniform3f(u.ring, 0, 0, 1); this.k = 1;
      };
      for (const q of [...units].sort((a, b) => depth(a) - depth(b))) {
        const at = q.at || [0, 0, 0], yaw = q.yaw || 0, hero = this.skin(q, at, yaw);
        const mount = q.mount && this.skin(q.mount, [at[0], at[1], at[2] - (q.up || 0)], yaw);
        const all = () => { mount?.(); hero(); };
        if (line != 'none') {
          gl.uniform4f(u.paint, ...pen);
          if (own) {                                      // 제 색의 선은 앞에 있는 도트의 색을 따라야 하므로 깊이를 본다
            gl.clear(gl.DEPTH_BUFFER_BIT); gl.depthRange(.998, 1); ring(t, 0, all); gl.depthRange(0, 1);
          } else { gl.disable(gl.DEPTH_TEST); ring(t, 0, all); gl.enable(gl.DEPTH_TEST); }
          if (thin && !quick) ring(t * thin, 2.2, all);
        }
        gl.uniform3f(u.off, 0, 0, 0); gl.uniform4f(u.paint, 0, 0, 0, 0);
        if (!mount) { hero(); continue; }
        // 말과 사람의 경계는 바깥 선과 같은 굵기: 화소마다 누구인지 적어 두고(1 말, 2 사람)
        // 앞에 있는 쪽의 선을 뒤쪽 위에만 긋는다. 같은 칸에 겹치면 사람이 앞
        const who = (f, v) => gl.stencilFunc(f, v, 3);
        gl.enable(gl.STENCIL_TEST); gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
        who(gl.ALWAYS, 1); mount(); gl.uniform3f(u.off, 0, 0, -.08 * cell); who(gl.ALWAYS, 2); hero();
        if (line != 'none') {
          gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP); gl.depthMask(false); gl.uniform4f(u.paint, ...pen);
          who(gl.EQUAL, 1); ring(t, -.08, hero); who(gl.EQUAL, 2); ring(t, 0, mount); gl.depthMask(true);
        }
        gl.disable(gl.STENCIL_TEST);
      }
      this.aura(units);
    }

    /* 몸에 붙어 늘 도는 이펙트(hero.fx): 유닛에 t(ms)가 있을 때만, 몸을 다 그린 뒤 선 없이.
       입자 = 빛 칸(깊이를 써서 몸 뒤는 가려진다) · 구체 = 더하기 빛(깊이 안 씀 — 앞뒤 겉면이 다 보이고 몸 뒤는 몸이 가린다) */
    aura(units) {
      const list = units.filter(q => q.hero?.fx && q.t != null && q.c >= 0);
      if (!list.length) return;
      const gl = this.gl, { m, d } = this.now, F = this.fxp ??= (() => {
        const p = gl.createProgram();
        for (const [t, s] of [[gl.VERTEX_SHADER, FXV], [gl.FRAGMENT_SHADER, FXF]]) {
          const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o);
          if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o));
          gl.attachShader(p, o);
        }
        gl.bindAttribLocation(p, this.la, 'a'); gl.bindAttribLocation(p, this.lb, 'b'); gl.linkProgram(p);     // 몸과 같은 자리의 입력(나눔 1)
        return { p, u: Object.fromEntries(['m', 'lo', 'at', 'sc', 'vd', 'yaw', 'fr', 's', 'pal'].map(n => [n, gl.getUniformLocation(p, n)])) };
      })(), u = F.u;
      gl.useProgram(F.p); gl.uniformMatrix4fv(u.m, false, m);
      const put = o => { gl.uniform3f(u.lo, ...o.lo); gl.bindBuffer(gl.ARRAY_BUFFER, o.b); this.at(0); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, o.n); };
      for (const q of list) {
        const fx = q.hero.fx, yaw = q.yaw || 0, cy = Math.cos(yaw), sy = Math.sin(yaw), at = q.at || [0, 0, 0], own = fx.gpu ??= new Map();
        if (!own.has(this)) own.set(this, { fr: [] });
        const g = own.get(this), i = q.hero.fxAt(q.t), sp = fx.sph;
        const tint = fx.tint ??= (() => { const t = new Float32Array(93); [...fx.pal, sp?.rgb].forEach((c, j) => c && t.set(c.map(e => e / 255), (j + 1) * 3)); return t; })();   // 1~ 입자 색, 다음 = 구체 색
        const cells = (lo, n, put1) => { const v = new Uint8Array(n[0] * n[1] * n[2]); put1(v); const o = quads({ lo, n, v }); return { lo, n: o.n, b: this.buffer(o.a) }; };
        gl.uniform3fv(u.pal, tint); gl.uniform1f(u.s, fx.s); gl.uniform3f(u.at, ...at); gl.uniform2f(u.yaw, cy, sy); gl.uniform2f(u.fr, 0, -1);
        put(g.fr[i] ??= cells(fx.lo, fx.n, v => { const a = fx.fr[i]; for (let k = 0; k < a.length; k += 4) v[(a[k] * fx.n[1] + a[k + 1]) * fx.n[2] + a[k + 2]] = a[k + 3]; }));
        if (!sp) continue;
        // 구체 칸: |가운데까지 거리 − r| < .5 인 한 칸 껍질, 바닥 위만 (이펙트시험/집정관/bake_archon.py 와 같은 식)
        g.sph ??= (() => { const lo = sp.c.map(e => Math.floor(e - sp.r - 1)), N = Math.ceil(2 * sp.r) + 3, tone = fx.pal.length + 1;
          return cells(lo, [N, N, N], v => { for (let x = 0, k = 0; x < N; x++) for (let y = 0; y < N; y++) for (let z = 0; z < N; z++, k++) {
            const w = [x + lo[0] + .5, y + lo[1] + .5, z + lo[2] + .5]; if (w[2] >= 0 && Math.abs(Math.hypot(w[0] - sp.c[0], w[1] - sp.c[1], w[2] - sp.c[2]) - sp.r) < .5) v[k] = tone; } }); })();
        gl.uniform3f(u.sc, ...sp.c); gl.uniform3f(u.vd, cy * d[0] + sy * d[1], cy * d[1] - sy * d[0], d[2]); gl.uniform2f(u.fr, ...sp.rim);
        gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.depthMask(false);
        put(g.sph);
        gl.disable(gl.BLEND); gl.depthMask(true);
      }
      gl.useProgram(this.p);
    }
  }
  return { Hero, Painter, open, load, gears, quads, mesh };
})();
if (typeof module != 'undefined') module.exports = DOT;
