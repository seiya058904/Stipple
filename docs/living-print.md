# The Living Print Studio · 本地交接

## 1. Baseline

起点 main = origin HEAD = 38d5f35983162b0838e1ecd3a28aae65e99b8444，初始无改动。Node 24.15、webpack 5.99.9、Mediabunny 1.49.0，npm test 10/10、npm run build 通过。Pages 从 main 用 Node 22、npm ci、test、build 发布 dist。本轮不触发发布。

原版已按需处理脏帧，复用纹理和 uniform，原尺寸单独输出，按需生成 mip，视频在 Worker 内同步消费解码表面并分块封装。保留这些路径和 Android sRGB 中转。先处理小幅人像网点遮挡、暗部线条及新增版种，再处理横滚库和预览空间，然后复测换版时网格分配、缩放和生命周期。

Windows Chrome 158.0.8127.108，ANGLE D3D11 RX 7900 XT。仓库根运行 `python -m http.server 43818 --bind 127.0.0.1`，打开 http://127.0.0.1:43818/dist/ ，控制台运行 `await (await import('/scripts/print-bench.js')).measure()`。首轮预热后六轮各 60 帧，GPU 查询批均值的中位数，ms/帧。固定 sample-frame.webp 放大至 3840×2160，上传一次。原版原尺寸 0.133、900 宽调阈值 0.058、Blueprint 粒度 1 调阈值 0.240、192 宽 Drypoint 0.065、原五版轮换 0.194、比较 0.0135。排除解码、上传、合成和编码。

实际文件用页面 Open file 依次加载 stipple/demo.mp4 和以下合成素材，1440×900 DPR 1，Vermilion 默认 18 fps，播放稳定后记录 3 秒 rAF 间隔，再测点击 Export video 至下载事件。每轮新浏览器。

```sh
ffmpeg -i stipple/demo.mp4 -f lavfi -i sine=frequency=660:sample_rate=48000 -t 5 -vf scale=3840:2160 -c:v libx264 -preset ultrafast -crf 19 -c:a aac 4k.mp4
```

检查人像和暗部辅用 scikit-image v0.24.0 的 astronaut.png 和 rocket.jpg，仅本地 QA。原尺寸输出留在仓库外。可在各阶段提交上重新构建。撤回时按逆序 git revert 对应本地提交，之后重新构建，不覆盖工作树。

## 2. Print engine

基线记录 6063071。保留编码 RGB 的 Rec.709 权重作为艺术明度，调色板和 toneOf 共用排序语义，非物理线性光。最低到最高为暗墨至纸色，四色情况下两种中间墨各成一版，最暗色指定叠印。孔版用红绿差分、错位采样、独立蓝噪阈值与纸纤维；美柔汀按明度打开多尺度凹点；木刻按局部梯度融合两个固定刀场，沿纹理打破等宽线。均无时间种子。

原五版依次软化临界网点、收窄银盐对比避免截白、按梯度长度抑制蓝晒底噪、将干刻默认改为 1 px 保留小幅五官、LCD 调整中点减少亮区并级。保留 1–2 px 双线性中心和更大粒度四点近似，非任意面积精确积分。

同一服务器控制台运行 `await (await import('/scripts/print-check.js')).verifyPrints()`，Chrome 384 组复绘与原尺寸网格逐字节核对通过。印样再生成用 `const a=document.createElement('a'); a.href=await (await import('/scripts/print-proofs.js')).proofs(); a.download='proofs.webp'; a.click()`，将下载文件置于 stipple/。固定 ID 对应 320×180 一行，不按数组长度切片。

## 3. Studio experience

引擎 64f4353。四列接触印样取代横向滑带，窄屏自适应，方向键和 Home/End 移焦，Enter 选取。移走画面上的开场遮罩，标题跟随工艺。调色摘要按明度排序，编辑器保持原位置。孔版套印、美柔汀颗粒和木刻粗糙度分别用一个 0–100% 控件，沿用每版会话状态和导出快照。不持久化个人媒体或配方。

Chrome 比较、键盘换版、专属滑块保持与重置、模拟触屏调色。15 个视口从 320×568 到 3840×2160，含 480×320 和 844×390。修复横屏工具区挤出和桌面多余滚动，复测页面宽高溢出为零，工具区内部可滚动。DPR 3 为模拟手机。
