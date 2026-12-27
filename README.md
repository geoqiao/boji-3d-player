# Boji 3D Player

一个可以旋转、逐帧播放和对比姿势的 3D 平板杠铃卧推演示。点选人体或肌群按钮可高亮肌肉，打开「角度与发力线」可同时查看关节内角、推起轨迹、重力方向和对齐参考线。

An interactive 3D bench-press viewer with frame stepping, form comparison, muscle selection, and live biomechanics overlays.

## 30 秒启动

准备 [Bun](https://bun.com/)（项目锁定 1.3.13）和支持 WebGL 2 的浏览器。在项目根目录运行：

~~~sh
bun install
bun run dev
~~~

打开终端打印的本地地址。生产构建与预览：

~~~sh
bun run typecheck
bun run build
bun run preview
~~~

`dist/` 可以放到任意静态 HTTP 服务。用鼠标或方向键旋转，滚轮或双指缩放。手机可触摸拖动模型。

## 原理

身体网格、灰度贴图和 19 骨 Rig 是共享资产。`TTF1` 动作包只需 153,968 字节，携带姿态矩阵、节奏、杠铃位置和肌群分组。播放器在 CPU 上蒙皮，Three.js 实时绘制。 [复用手册、文件清单和二进制格式](docs/reusable-guide.md)

## 许可与致谢

Boji 的原始贡献使用 [MIT](LICENSE)。感谢 TalktoFit 提供播放器基础、模型和动作，Gym3D 提供器械源几何，Three.js 提供实时渲染。再分发请保留 [完整第三方许可与资产来源](THIRD_PARTY_NOTICES.md)。
