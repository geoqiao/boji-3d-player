# 共享骨架与轻量动作包 · 3D 渲染复用手册

## 1. 三分钟看懂

`TTF1` 像一本简短的动作说明书。人体 Rig 带有 19 根骨、网格、权重和 UV，人体表面共用一张 2048 × 2048 灰度 JPEG。动作包记录每个关键姿态的骨骼矩阵、杠铃轨迹和肌群分组。浏览器在 CPU 上更新网格，交给 Three.js 实时绘制，所以可以旋转视角、逐帧暂停、查看错姿和高亮任意肌群。

~~~mermaid
flowchart LR
    C["TTF1：节奏、姿态轨道、器械轨迹"] --> S["CPU：插值、蒙皮、更新法线"]
    R["共享 Rig：19 骨、网格、权重、UV"] --> S
    S --> D["Three.js 场景"]
    J["共享灰度 JPEG"] --> D
    E["共享器械几何"] --> D
    S --> B["3D 内角、箭头、对齐线"]
    B --> D
    B --> H["屏幕度数标签"]
~~~

| 方式 | 体积 | 区别 |
| --- | ---: | --- |
| 男版卧推动作包 | 153,968 B | 含正确轨道和三个错姿轨道。共享文件已经加载时，同 Rig 同器械的其他动作只增加自己的动作包。 |
| 首次加载男版卧推 | 2,940,830 B | 上一行加人体 Rig、皮肤、杠铃、卧推凳，共八个文件。 |
| 每个动作单独内嵌网格与贴图 | 人体共享资源原始文件共 1,983,660 B | 用 GLB 可以做共享资源或单文件。若每个文件都内嵌人体，模型和贴图会随动作重复下载。实际 GLB 体积取决于导出与压缩。 |
| 固定视角视频 | 随时长、码率和机位数量变化 | 机位在导出时固定；要看另一角度需另一视轨。 |

## 2. 许可与来源

- TalktoFit 提供 MIT 播放器基础、Rig、皮肤、基础格式和实例。CPU 混合蒙皮、肌群平滑染色、约 0.6 秒的正确/错误姿势混合和 6° 取景来自该播放器。肩肘附近使用双四元数，其余顶点用线性混合。 [TalktoFit 源码与来源信息](https://github.com/cihataykas/talktofit-3d-exercises/tree/f28f0b3bc43bdb826dd366a48aceba1b00261d20)
- Gym3D 提供 MIT 器械源几何。发行的杠铃与卧推凳是 TalktoFit 转换后的 JSON + BIN，随上游 Gym3D 许可证提供。 [Gym3D 源码](https://github.com/devteamdrew/gym3d/tree/6d4d3183bb5e8739a1fef5063fe048bd7049dfdf)
- 本仓库新增或整理了 3D 内角与度数标签、教学箭头、世界固定参考线、可用鼠标与键盘操作的独立演示。手册最后附可运行的 TTF1 打包示例。 [本仓库 MIT 许可](../LICENSE)

再分发时保留根目录 MIT、TalktoFit 和 Gym3D 的完整版权与许可。若分发 Three.js 或它的打包副本，同时保留其 MIT 许可。使用外部新模型与动作时核对素材许可，并记录版本与原作者。 [第三方完整许可、逐文件来源及校验值](../THIRD_PARTY_NOTICES.md)

## 3. 复用文件清单

[静态文件](../public/media/talktofit)由 Vite 原样复制。示例动作真实 ID 是 `barbell-bench-press`，体型是 `male`，故动作文件名为 `barbell-bench-press-male.bin`。

| 目录 | 文件 | 数量 | 字节 |
| --- | --- | ---: | ---: |
| `skins/` | `male.jpg` | 1 | 752,393 |
| `rigs/` | `body-grip-male.{json,bin}` | 2 | 1,231,267 |
| `clips/` | `barbell-bench-press-male.bin` | 1 | 153,968 |
| `equipment/` | `bar-heavy.{json,bin}`、`gym-olympic-flat-bench.{json,bin}` | 4 | 803,202 |
| 许可证 | `LICENSE.txt`、`equipment/gym3d-LICENSE.txt` | 2 | 2,145 |
| 合计 | 八个资产加两个许可文本 | 10 | **2,942,975** |

要接入更多动作，复制该动作的 `clips/<id>-<sex>.bin`、体型贴图和 `rig` 文件对，再按头部 `prop`、`stationary`、`pieces` 和 `rigid` 引用补齐器械。同一播放器中的 Rig、贴图和器械会被复用。

| 模块 | 用途和依赖 |
| --- | --- |
| [主入口](../src/main.ts) | 接驳播放器、按钮、播放时间轴和 HTML 标签。可在自己的前端替换。 |
| [index.ts](../src/lib/talktofit/index.ts) | `ExercisePlayer`。调度加载、播放、对比、相机及渲染。依赖 Three.js、OrbitControls 和其余核心模块。 |
| [asset.ts](../src/lib/talktofit/asset.ts) | 读取 TTF1 头及数组，加载、缓存 JSON + BIN 文件对。使用 `fetch` 和 TypedArray。 |
| [skin.ts](../src/lib/talktofit/skin.ts) | 采样轨道、蒙皮、重算法线、求器械轨迹和解剖锚点。依赖 Three.js 数学类和 `asset` 类型。 |
| [paint.ts](../src/lib/talktofit/paint.ts) | 在皮肤网格扩散肌群和错姿着色。依赖 `Skin` 类型。 |
| [bio-overlay-3d.ts](../src/lib/talktofit/bio-overlay-3d.ts) | 绘制和复用三维箭头、弧、扇面与参考虚线，并把标签投影到屏幕。依赖 Three.js、`bio-guides` 和 `Skin`。 |
| [bio-guides.ts](../src/lib/talktofit/bio-guides.ts) | 算三维角度及方向。`layoutBioLabels` 用于二维标签避让。依赖 Three.js、`skin` 类型和配置。 |
| [bio-guide-profiles.ts](../src/lib/talktofit/bio-guide-profiles.ts) | 只注册卧推的角度、箭头、参考线和错姿提示。依赖 `LandmarkId` 类型。 |

## 4. 核心数据格式规范

### 4.1 共享 Rig：`rigs/<rig>.json` + `rigs/<rig>.bin`

JSON 有 `layout`、`joints`、`counts`、`colors`。`layout[name] = [byteOffset, byteLength]`，相对于配对 BIN 的首字节。BIN 由数组和对齐填充拼接，入口由 `layout` 决定。多字节数字按小端读取。`counts` 是各组的索引数，`colors` 是对应的整数颜色值，当前 Rig 只有一个基础组。例：`body-grip-male` 的 `counts=[130551]`、`colors=[12437191]`，BIN 长 1,230,912 B。

| 段 | 类型与长度 | 用法 | `body-grip-male` 的实际 `[偏移, 字节数]` |
| --- | --- | --- | --- |
| `weld` | `Uint16` × 绘制顶点数 | 每个 UV 绘制顶点映射到一个无缝皮肤顶点。UV 接缝处可有多个绘制顶点共用一个无缝顶点。 | `[0, 80970]` |
| `uv` | `Uint16` × 2 × 绘制顶点数 | 每顶点 `[u,v]`，除以 65535 归一化，贴图原点在左上；Three.js 设 `normalized=true`、`texture.flipY=false`。 | `[80972, 161940]` |
| `indices` | `Uint16` × 三角形数 × 3 | 三个绘制顶点索引一组，索引从零开始。 | `[242912, 261102]` |
| `spans` | `Uint8` × 无缝顶点数 | 每个顶点有几个骨骼影响项，当前实物为 1–5。累加前序的 `spans` 得到本顶点影响项起点。 | `[504016, 21804]` |
| `bones` | `Uint8` × 影响项数 | 每个影响项的骨序号，查 `joints`。 | `[525820, 41476]` |
| `bind` | `Float32` × 4 × 影响项数 | 每项 `[w*x,w*y,w*z,w]`，`[x,y,z]` 在该骨的绑定坐标中，已乘好权重。 | `[567296, 663616]` |

19 根骨的完整顺序（0 起算）：

```text
0 pelvis     1 chest     2 head
3 thighL     4 shinL     5 footL
6 upperL     7 fore0L    8 fore1L    9 fore2L    10 gripL
11 thighR    12 shinR    13 footR
14 upperR    15 fore0R   16 fore1R   17 fore2R   18 gripR
```

`pelvis/chest/head` 是骨盆、胸和头，`thigh/shin/foot` 是大腿、小腿和脚，`upper` 是上臂，`fore0/1/2` 是前臂的多段变形，`grip` 是手部。这里的 `L` 是 **负 X**，面向 `+Z` 的人物自身的右侧，`R` 反之。立姿参考为 `+Y` 向上、地面 `Y=0`，距离单位为米。`joints` 只有名称和顺序，父子树、绑定姿态的完整矩阵以及关节限制没有序列化到这个 JSON；不要当成通用骨骼导入文件。 [上游格式规范](https://github.com/cihataykas/talktofit-3d-exercises/blob/f28f0b3bc43bdb826dd366a48aceba1b00261d20/docs/FORMAT.md)

### 4.2 动作包：`clips/<id>-<sex>.bin`

| 文件字节区间 | 内容 |
| --- | --- |
| `[0, 4)` | ASCII `TTF1`，原始字节 `54 54 46 31`（十六进制）。 |
| `[4, 8)` | `Uint32 LE`，数组区的绝对起始偏移 `start`，须 ≥16、16 字节对齐、且小于文件长度。 |
| `[8, start)` | UTF-8 JSON 头，末尾用 ASCII 空格 `0x20` 补齐到 `start`，可能刚好无需填充。解析前保留空格即可；不要用 `0x00` 填 JSON 区。 |
| `[start, EOF)` | TypedArray 数据。各段由 `layout[name] = [offset, size]` 定位，两个数字都以字节计，相对于 `start`，`size` 不含填充。实作时各段起始相对偏移取 4 字节对齐。 |

**如何读头部**

| 字段 | 类型与语义 |
| --- | --- |
| `rig` / `rigHash` | 两个字符串。Rig 文件对的基名；Rig BIN 的 SHA-256 十六进制摘要。当前动作实测匹配。播放器读取 `rig`，自身不验证摘要，导入工具可据此校验文件配对。 |
| `fps` / `steps` | 数字帧率；阶段起点帧号的二维数组。示例为 `30` 和 `[[0]]`。Web 播放时钟读 `fps`，总播放帧数取 `depth.length`。 |
| `paths` / `layout` | `姿势 ID → 段名`，应有 `good`；`段名 → [偏移, 字节数]`。多个姿势可指向同一个段名。Bar 等后缀接在**段名**上。 |
| `counts` / `colors` | 两个数字数组，按组排列。`counts[0]` 是剩余身体的索引数，后面是每个肌群的索引数，都是 3 的倍数，总和等于 Rig 的 `indices.length`。`colors` 对应各组颜色；皮肤实际颜色和肌群色由播放器材质、`accent` 和强度控制。 |
| `prop?` / `propJoints?` | 移动器械基名。无 `propJoints` 时单件器械跟 `<path>Bar` 的世界位置；有时按 `propJoints` 中的骨名分别附着并跟随位置和旋转。 |
| `stationary?` / `pieces?` | 固定器械基名；带初始位姿的固定器械列表，每项 `[name, x, y, z, qx, qy, qz, qw]`。 |
| `rigid?` / `parts?` | 刚体零件基名列表，对应 `<path>Rigid`。简单形体数组，`[shape, width, depth, color]` 是移动件，附加 `ax,ay,az,bx,by,bz` 则是固定件。`shape` 取 0 圆柱、1 方盒、2 球。 |
| `camera` / `guides?` | 默认镜头；按错姿 ID 查的镜头。每项 `{center:[x,y,z],from:[x,y,z],height,width,radius?}`，`from` 是目标到相机的方向，`radius` 是错姿高亮沿皮肤扩散距离。 |
| `bounds?` / `shadows?` / `water?` | 场景包围盒 `[minXYZ,maxXYZ]`；地面阴影 `[x,z,radius,opacity][]`；水面高度。`bounds` 未被这个 Web 播放器用于取景，`water` 是兼容字段，示例未含此字段。 |
| `timings?` / `offsets?` / `overheadSwitch?` | 兼容字段，示例未使用。`timings` 为姿势 ID → 替代 `depth` 的数组段；`offsets` 指需要加上固定矩阵差量的姿势名，可附中间步；`overheadSwitch` 指定一个错姿，在过渡时临时调整路径采样，让杠铃绕开头。 |

**如何读数组**

| 段名 | 类型、形状和含义 |
| --- | --- |
| `depth` | `Float32[播放帧数]`，每帧一个 `[0,1]` 归一化路径位置。示例为 108 帧。`timings` 引用的段若存在，取同样形状。 |
| `<path>` | `Float32[K × 19 × 12]`，姿态采样优先，其次骨序，最后矩阵。`K=字节数/(19×12×4)` 必须为整数且至少 2，示例 K 为 55 或 33。相邻采样可插值，不同姿势的 K 可以不同。 |
| `faces` | `Uint16[]`，Rig 原始三角形序号（从 0 起），按肌群依次拼接。每组占 `counts[group]/3` 项，`group` 从 1 开始。运行时按原顺序列出未标记三角形，再拼 `faces`，从而让每组索引连续。 |
| `<region>L` / `<region>R` | `Uint16[]`，错姿区域的无缝皮肤顶点序号，例 `elbowsL` 和 `elbowsR`。对比时取同名两侧种子，按当前姿态网格边上距离衰减。 |
| `<path>Bar` | `Float32[K × 3]`，每个姿态的单件器械中心 `x,y,z`，旋转不在本段。 |
| `<path>Parts` | `Float32[K × M × 6]`，每个姿态按 `parts` 中四字段移动件的顺序排两端点 `ax,ay,az,bx,by,bz`；`M` 是移动件数。 |
| `<path>Rigid` | `Float32[K × R × 7]`，每个姿态按 `rigid` 中的顺序排列 `x,y,z,qx,qy,qz,qw`；`R` 是零件数。播放器把插值后的四元数归一化。 |
| `<mode>` / `<mode>Ramp`（可选差量兼容段） | 对 `offsets` 中的姿势名，前者是 `Float32[19 × 12]` 最终矩阵差量，后者是 0 或多个同尺寸中间差量。运行时在零差量、中间步、最终差量之间按姿势混合权重取值。段名用姿势 ID。 |

矩阵是**行序的 3×4 仿射矩阵**。`f = 12 × (sampleIndex × 19 + jointIndex)` 是矩阵在轨道 Float32 数组中的起点。对普通线性蒙皮影响项，读取 `b=[w*x,w*y,w*z,w]`，对每行做四项点积并把各骨贡献相加。不要再乘一次 `w`。

```text
[r00 r01 r02 tx]       x' = r00*x + r01*y + r02*z + tx
[r10 r11 r12 ty]       y' = r10*x + r11*y + r12*z + ty
[r20 r21 r22 tz]       z' = r20*x + r21*y + r22*z + tz
```

播放帧 `frame` 先取该帧的 `depth`，乘以 `K-1`，在相邻两个姿态样本之间插值。对设有旋转中心的关节，代码用四元数球面插值和中心补偿；其余矩阵逐项插值。对比用大约 0.6 秒的平滑权重过渡，启用系统减少动态效果时立即切换。若存在 `tempo` 轨道但没有独立 `timings.tempo`，播放器切到该模式时以两倍速推进。示例未使用此模式。

**实物核对锚点**：`barbell-bench-press-male.bin` 为 153,968 B，`start=1632`。`depth=[0,432]` 是 108 播放帧，`good=[432,50160]` 是 55 个关键姿态，`goodBar=[58068,660]` 是同样 55 个器械点，`faces=[50592,7474]` 是 3,737 个已分组的三角形。`flare`、`half`、`hips` 各有 33 个关键姿态。示例中的器械是移动的杠铃与固定的卧推凳，头分别用 `prop` 和 `pieces` 引用。

**器械文件对**和 Rig 一样靠 JSON `layout` 定位 BIN。`positions` 与 `normals` 都是每顶点 3 个 Float32，`indices` 是 Uint16 三角形索引，`counts`、`colors` 对应材料分组。写验证器时检查段边界、类型大小、相对起点对齐、索引范围和器械引用完整性。比如 `sum(spans)=bones.length=bind.length/4`，`sum(counts.slice(1))/3=faces.length`。不要在校验边界之前按头中声明的长度分配大块内存。

## 5. 最小接入

1. [整个演示的安装和启动见 README](../README.md)。用自己的网页时，复制 `src/lib/talktofit/` 七个模块和第 3 节的资产与许可。运行时依赖只有 `three@0.188.0`，OrbitControls 随 Three.js 提供。
2. 用 `bun add three@0.188.0` 和 `bun add -d @types/three@0.188.0 typescript@6.0.3`。本仓库同时锁定 Vite 8.4.6 和 Bun 1.3.13。
3. 挂载下方 Canvas 与按钮。Canvas 必须有可见宽高。给 `data` 传静态 URL，使用 Vite 时可取 `import.meta.env.BASE_URL + 'media/talktofit'`。播放器在 `load()` 成功后自行调度动画和渲染。

~~~html
<div style="position:relative; max-width: 56rem">
  <canvas id="model" style="display:block; width: 100%; height: 26rem"></canvas>
  <div id="labels" style="position:absolute; inset:0; pointer-events:none"></div>
</div>
<button id="good" type="button">正确姿势</button>
<button id="wrong" type="button">肘部外展</button>
<button id="bio" type="button" aria-pressed="false">角度与发力线</button>
<script type="module" src="/src/example.ts"></script>
~~~

把下方保存为 `src/example.ts`，再在上面的页面加载。完整页面的 [标签避让与播放控制](../src/main.ts) 可直接复用。

~~~ts
import { ExercisePlayer } from './lib/talktofit/index'

const canvas = document.querySelector<HTMLCanvasElement>('#model')!
const hud = document.querySelector<HTMLElement>('#labels')!
const bio = document.querySelector<HTMLButtonElement>('#bio')!
const mistake = { id: 'flare', region: 'elbows' }

const player = new ExercisePlayer(canvas, {
  data: import.meta.env.BASE_URL + 'media/talktofit',
  autoRotate: false,
  onMuscle: (muscle) => player.select(muscle),
  onBioLabels(labels) {
    hud.replaceChildren(...labels.filter((label) => !label.clipped).map((label) => {
      const pill = document.createElement('span')
      pill.textContent = label.text
      pill.title = label.ariaLabel ?? label.text
      Object.assign(pill.style, {
        position: 'absolute',
        left: label.x + 'px',
        top: label.y + 'px',
        padding: '3px 6px',
        background: '#fff',
      })
      return pill
    }))
  },
})

player.pause()
if (await player.load('barbell-bench-press', 'male', [1, 0.6, 0.6])) {
  document.querySelector<HTMLButtonElement>('#good')!.onclick = () => player.compare(mistake, false)
  document.querySelector<HTMLButtonElement>('#wrong')!.onclick = () => player.compare(mistake, true)
  bio.onclick = () => {
    player.setBioOverlay(!player.bioOverlay)
    bio.setAttribute('aria-pressed', String(player.bioOverlay))
  }
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) player.play()
  else player.pause()
}

window.addEventListener('pagehide', (event) => {
  if (!event.persisted) player.dispose()
})
~~~

- 切动作时先清空 HUD，再调用 `await player.load(id, sex, shares)`。新的加载会取消上一次请求。每次加载重置姿势和肌群，应用侧的按钮状态也随之重置。局部姿势对比传 `{ id, region }`，第二参数为 `false` 时沿用相同视角看正确姿势。`compare(null)` 返回初始取景。
- `shares` 对应 `counts[1…]` 的肌群组，示例为胸肌、前三角肌、肱三头肌。`select(0)` 显示全部。慢放设置 `player.speed = 0.5`，单帧用 `pause()` 后 `seek(player.frame + 1)`。
- 三点内角由关节点指向两端的三维向量计算，伸直为 180°。肩外展角用上臂段与胸部下轴投影到胸部额状面后求夹角。通常标签只显示度数，选中指定错姿时可以附短提示。三层线分别表示推起路径方向、世界竖直向下的重力、以正确轨道第 0 帧固定的竖直参考。箭头长度由配置指定，方向和肌群色用于教学演示。

## 6. 自建或修改动作

### 改轨道时，沿用同一套 Rig

1. **复制模板。** 选择手型、体型和接触方式最接近的动作，用其 `rig`、`rigHash`、网格和部件引用。首轮保持同一个 Rig 的 BIN、JSON 和贴图成套。双体型发布需要分别制作并验证两个包。
2. **输出真正的蒙皮矩阵。** 在你的制作工具里可维护父子关节树，导出前累乘父级变换。每个输出矩阵要把 `bind` 使用的坐标映到已摆姿态的世界坐标。若导出的本地绑定轴和当前 Rig 的绑定轴不同，用 `M = P_current × inverse(P_rest) × B_rig` 转换：`P_current/P_rest` 是制作工具内同一骨的两套世界矩阵（已统一轴和单位），`B_rig` 把该 `bind` 的输入空间映进静止世界。对以身体静止坐标储存绑定的骨，`B_rig` 为单位变换；`gripL/R` 用 `skin.ts` 的 `makeJoint` 所定义的手部静止朝向和原点。上臂、前臂的旋转中点同样见 `makeJoint`。验证静止帧和握手中心的对位后再导出。把最终矩阵按第 4 节的 19 骨顺序和行序写入，不能直接把 Three.js `Matrix4.elements` 的列序数组截 12 项。
3. **保持所有并行轨一致。** 可换 `good` 或错姿轨道，改变采样数 `K` 时要同步重采样同段名的 `Bar/Parts/Rigid`。按播放帧生成 `depth`；循环动作首末姿态及器械应对上，节奏由 `depth` 或 `fps` 决定。换 Rig 拓扑时要重算 `faces` 和两侧种子，换 Rig BIN 时更新 `rigHash`。新 ID 同步填肌群顺序、错姿 ID 与区域名。要显示 3D 引导，还要以新 `clipId` 注册引导配置并校准其锚点和方向。
4. **选择生成方式。** 从公开 TalktoFit 工作副本新做动作，在 `motions/sets/` 参考类似动作定义关键姿、站位、抓握、节奏和肌群。`flow.py` 求中间姿势并处理部分接触约束，`mistakes.py` 生成错姿，`build.py` 输出数据。上游需要 Python ≥3.10 和 NumPy。已有成套 Rig 时可直接做动作，不用重跑 `bodies.py`。以下命令从上游仓库根运行，生成会写该副本的 `data/`。 [上游生成、检查与制作说明](https://github.com/cihataykas/talktofit-3d-exercises/blob/f28f0b3bc43bdb826dd366a48aceba1b00261d20/motions/README.md)

```sh
uv run --no-project --with numpy motions/build.py barbell-bench-press
uv run --no-project --with numpy motions/check.py barbell-bench-press
uv run --no-project --with numpy motions/check.py wrong
uv run --no-project --with numpy motions/hold.py
uv run --no-project --with numpy motions/files.py
```

### 把已有 TTF1 重新打包（可直接复制运行）

将下面保存为 `repack-ttf1.mjs`。输入文件保留原样，输出使用新路径。不提供第三个路径参数时，示例只调整 `depth` 的时间分布，保持第一帧、循环边界和关键姿态不变；提供后以一段**等长、无文件头、小端 Float32** 的轨道替换 `paths.good` 指向的 19 骨矩阵区。后一种只演示改同样采样数的轨道，涉及器械接触时还要从同一次导出更新对应并行轨。

```js
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'

const [input, output, replacementPath] = process.argv.slice(2)
if (!input || !output) {
  throw new Error('bun repack-ttf1.mjs <原动作.bin> <新动作.bin> [等长矩阵.f32]')
}

const file = readFileSync(input)
assert.ok(file.length >= 16 && file.toString('ascii', 0, 4) === 'TTF1')
const start = file.readUInt32LE(4)
assert.ok(start >= 16 && start % 16 === 0 && start < file.length)
const header = JSON.parse(file.toString('utf8', 8, start))
const sections = new Map()
for (const [key, [offset, size]] of Object.entries(header.layout)) {
  assert.ok(Number.isSafeInteger(offset) && Number.isSafeInteger(size)
    && offset >= 0 && size >= 0 && offset + size <= file.length - start, key)
  sections.set(key, Buffer.from(file.subarray(start + offset, start + offset + size)))
}

if (replacementPath) {
  const key = header.paths.good
  const old = sections.get(key)
  const next = readFileSync(replacementPath)
  const poseBytes = 19 * 12 * 4
  assert.ok(old && next.length === old.length
    && next.length >= 2 * poseBytes && next.length % poseBytes === 0)
  for (let offset = 0; offset < next.length; offset += 4) {
    assert.ok(Number.isFinite(next.readFloatLE(offset)))
  }
  sections.set(key, next)
} else {
  const depth = sections.get('depth')
  assert.ok(depth && depth.length > 0 && depth.length % 4 === 0)
  for (let offset = 0; offset < depth.length; offset += 4) {
    const value = depth.readFloatLE(offset)
    assert.ok(value >= 0 && value <= 1)
    depth.writeFloatLE(value * value * (3 - 2 * value), offset)
  }
}

const layout = Object.create(null)
const chunks = []
let cursor = 0
for (const [key, data] of sections) {
  layout[key] = [cursor, data.length]
  const pad = Buffer.alloc((4 - data.length % 4) % 4)
  chunks.push(data, pad)
  cursor += data.length + pad.length
}
const json = Buffer.from(JSON.stringify({ ...header, layout }), 'utf8')
const payloadStart = Math.ceil((8 + json.length) / 16) * 16
const prefix = Buffer.alloc(payloadStart, 0x20)
prefix.write('TTF1', 0, 'ascii')
prefix.writeUInt32LE(payloadStart, 4)
json.copy(prefix, 8)
writeFileSync(output, Buffer.concat([prefix, ...chunks]), { flag: 'wx' })
```

```sh
bun repack-ttf1.mjs public/media/talktofit/clips/barbell-bench-press-male.bin bench-eased-male.bin
```

要播放结果，把新文件放到 `clips/`，用 `load('bench-eased', 'male', shares)`。此动作保留原肌群和错姿映射；新增 ID 若需叠层，可复用卧推配置并按动作重新校准。

### 实操验收

- **防反折。** 对膝、肘、腕查看正侧两面和全周期，监测弯曲平面及方向。单用 0°–180° 的无符号内角无法区分正常屈曲与过伸。检查四元数连续性、采样间跳变、足底锁定、双手和杠铃/把手接触。变形过渡也要抽样。
- **防自穿模。** 对模特实网格和器械做碰撞/距离检查，重点扫肩腋、前臂贴躯干、膝与胸、腿与坐垫、杠铃与头、手和把手。扣除预期的接触面；逐帧和中间插值交叉检查，并旋转相机确认遮挡。上游检查能筛出部分问题，运行时对比并没有通用碰撞修正器。
- **防切动作残留。** 开始加载时清空 HUD 子节点和 ID 缓存，关闭或切离 3D 时也清空。每帧删除未见到的旧标签，更新 `title` 和 `aria-label`。并发加载时丢弃比当前选择早的结果；3D 几何随 `setClip(null)` 隐藏，旧模型在替换后释放。页面销毁时调用 `dispose()`。
- **长焦取景。** 竖直视野角维持 6°，用 `distance = max(height, width/aspect) / (2 × tan(3°))` 求距离，沿 `camera.from` 的单位方向从 `camera.center` 后退。这样能减弱近处肢体被放大的透视。若嵌入时有面板覆盖视口，用 `setVerticalInsets(topPx, bottomPx)` 为 HUD 预留边距。看一遍正面、侧面、斜面和错姿局部，确认手脚、道具、标签都在画面内。
